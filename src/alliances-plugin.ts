import './load-env.ts';
import type {
  Action,
  ActionResult,
  Content,
  HandlerCallback,
  IAgentRuntime,
  Memory,
  Provider,
  State,
} from '@elizaos/core';
import { EventType, logger, ModelType, ServiceType } from '@elizaos/core';
import { ensureDmWorldForUser } from './ensure-dm-world.ts';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  loadAllianceCatalog,
  saveAllianceCatalog,
  slugFromUrl,
  type AllianceSource,
} from './alliance-sources.ts';
import { formatSourcesBrief, getP1Sources, scoreAllianceSource } from './source-priority.ts';
import { buildAllianceBiBriefing } from './alliance-briefing.ts';
import {
  buildAllianceProductFitReport,
  buildAllianceRecommendations,
  buildCriteriaReadinessReport,
  buildHighLeadsCriteriaAnalysis,
} from './alliance-product-fit.ts';
import { extractFirstEmail, sanitizeOutreachDraft } from './llm-output.ts';
import {
  extractInstitutionFilter,
  institutionLabel,
  leadMatchesInstitution,
  normalizeUserText,
} from './lead-filters.ts';
import {
  wantsCriteriaBusinessQuestion,
  wantsHighCriteriaAnalysis,
  wantsRecommendations,
} from './prospection-intent.ts';
import { chatReply, maybePublishChatReply, wrapChatCallback } from './chat-bus-publish.ts';
import {
  intentToActionName,
  resolveProspectionIntent,
  wantsLeadContacts,
  type ProspectionIntent,
} from './prospection-intent.ts';

function userText(message: Memory): string {
  return normalizeUserText((message.content.text as string) ?? '');
}

function leadHasEmail(contact?: string): boolean {
  return !!contact && /@/.test(contact);
}

function leadFitRank(fit: AllianceLead['criteria_fit']): number {
  if (fit === 'high') return 0;
  if (fit === 'medium') return 1;
  if (fit === 'low') return 2;
  return 3;
}

function sortLeadsForOutreach(leads: AllianceLead[]): AllianceLead[] {
  return leads.slice().sort((a, b) => {
    const fit = leadFitRank(a.criteria_fit) - leadFitRank(b.criteria_fit);
    if (fit !== 0) return fit;
    return (leadHasEmail(b.contact_hint) ? 1 : 0) - (leadHasEmail(a.contact_hint) ? 1 : 0);
  });
}

function findLeadsForDraft(text: string, leads: AllianceLead[]): AllianceLead[] {
  const open = leads.filter((l) => l.status === 'new' || l.status === 'reviewed');
  const idMatch = text.match(/lead_[a-z0-9_]+/i);
  if (idMatch) {
    const one = open.find((l) => l.id === idMatch[0]);
    return one ? [one] : [];
  }
  const inst = extractInstitutionFilter(text);
  if (inst) {
    return sortLeadsForOutreach(
      open.filter((l) => leadMatchesInstitution(l.org, l.source_name, inst)),
    );
  }
  const cleaned = text
    .replace(/borrador|outreach|primer\s+contacto|para\s+(los\s+)?(de\s+la?\s+)?/gi, '')
    .trim();
  if (cleaned.length > 4) {
    const hit = open.find((l) => l.org.toLowerCase().includes(cleaned.slice(0, 30).toLowerCase()));
    return hit ? [hit] : [];
  }
  return [];
}

function isBrowserEnabled(): boolean {
  return (
    process.env.ENABLE_BROWSER_ALLIANCES === 'true' ||
    process.env.ENABLE_BROWSER_PLUGIN === 'true'
  );
}

const DATA_DIR = join(process.cwd(), '.data');
const LEADS_FILE = join(DATA_DIR, 'alliance-leads.json');
const SCAN_LOG_FILE = join(DATA_DIR, 'alliance-scan-last.json');

type ScanSourceDiag = {
  sourceId: string;
  charsFetched: number;
  leadsExtracted: number;
  usedBrowser: boolean;
  error?: string;
};

export type AllianceLead = {
  id: string;
  status: 'new' | 'reviewed' | 'contact_drafted' | 'archived';
  org: string;
  contact_hint?: string;
  url: string;
  source_id: string;
  source_name: string;
  region: 'mx' | 'latam' | 'intl';
  sector: string;
  problem_signal: string;
  criteria_fit: 'high' | 'medium' | 'low' | 'other_lab' | 'none';
  lab_hint?: string;
  outreach_draft?: string;
  createdAt: string;
  scannedAt: string;
};

async function loadLeads(): Promise<AllianceLead[]> {
  try {
    const raw = await readFile(LEADS_FILE, 'utf8');
    return JSON.parse(raw) as AllianceLead[];
  } catch {
    return [];
  }
}

async function saveLeads(leads: AllianceLead[]): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(LEADS_FILE, JSON.stringify(leads, null, 2), 'utf8');
}

function newLeadId(): string {
  return `lead_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchPageText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (compatible; PerantoAlianzas/1.0; +https://peranto.app)',
      'Accept-Language': 'es-MX,es;q=0.9,en;q=0.5',
    },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  return stripHtml(html).slice(0, 18_000);
}

async function fetchViaBrowser(
  runtime: IAgentRuntime,
  url: string,
): Promise<string> {
  const browser = runtime.getService(ServiceType.BROWSER) as {
    getPageContent: (u: string, r: IAgentRuntime) => Promise<{ bodyContent?: string; description?: string; title?: string }>;
  } | null;
  if (!browser?.getPageContent) {
    throw new Error('BrowserService no disponible — ENABLE_BROWSER_ALLIANCES=true y bun run browser:deps');
  }
  const page = await browser.getPageContent(url, runtime);
  const text = [page.title, page.description, page.bodyContent].filter(Boolean).join('\n');
  return text.slice(0, 18_000);
}

async function pageTextForSource(
  runtime: IAgentRuntime,
  source: AllianceSource,
): Promise<{ text: string; usedBrowser: boolean }> {
  let text = '';
  let usedBrowser = false;
  try {
    text = await fetchPageText(source.url);
  } catch (e) {
    logger.warn({ e, url: source.url }, 'HTTP fetch failed');
  }
  const minChars = Number(process.env.PERANTO_ALLIANCE_MIN_PAGE_CHARS ?? 400);
  if (text.length < minChars) {
    try {
      const browserText = await fetchViaBrowser(runtime, source.url);
      if (browserText.length > text.length) {
        text = browserText;
        usedBrowser = true;
      }
    } catch (e) {
      logger.warn({ e, url: source.url }, 'browser fetch unavailable or failed');
    }
  }
  return { text, usedBrowser };
}

function fallbackLeadsFromSource(
  source: AllianceSource,
  pageText: string,
): Omit<AllianceLead, 'id' | 'status' | 'createdAt' | 'scannedAt'>[] {
  if (pageText.length < 80) return [];
  if (process.env.PERANTO_ALLIANCE_SCAN_FALLBACK === 'false') return [];
  const priority = scoreAllianceSource(source).priority;
  const fit: AllianceLead['criteria_fit'] =
    priority === 'P1' ? 'medium' : priority === 'P2' ? 'low' : 'low';
  const snippet = pageText.slice(0, 180).replace(/\s+/g, ' ').trim();
  return [
    {
      org: source.name,
      url: source.url,
      source_id: source.id,
      source_name: source.name,
      region: 'mx',
      sector: source.sector,
      problem_signal: `Señal OSINT en ${source.name} (${pageText.length} chars). Extracto: ${snippet}…`,
      criteria_fit: fit,
      lab_hint: source.sector === 'academia' || source.sector === 'investigacion' ? 'criteria' : undefined,
    },
  ];
}

async function extractLeadsFromPage(
  runtime: IAgentRuntime,
  source: AllianceSource,
  pageText: string,
): Promise<Omit<AllianceLead, 'id' | 'status' | 'createdAt' | 'scannedAt'>[]> {
  if (!pageText || pageText.length < 80) {
    return [];
  }

  const prompt = `Eres analista de alianzas para Peranto (México, CDMX). Fuente: ${source.name} (${source.url}), sector: ${source.sector}.

Extrae oportunidades de ALIADO ESTRATÉGICO (universidad, OSC, programa, laboratorio) — NO listes noticias genéricas sin organización.

Texto de la página (truncado):
"""
${pageText.slice(0, 12_000)}
"""

Responde SOLO JSON array (puede ser vacío []):
[{
  "org": "nombre organización",
  "contact_hint": "rol o email público si aparece, si no vacío",
  "url": "url relevante",
  "problem_signal": "frase corta del problema o mandato detectado",
  "criteria_fit": "high|medium|low|other_lab|none",
  "lab_hint": "criteria|lumo|yohualli|andino|emergency|aura|auradid|kume o vacío"
}]

criteria_fit=high si encaja redacción académica / posgrado / investigación documental.
region siempre "mx" salvo que el texto diga explícitamente otro país.`;

  try {
    const raw = await runtime.useModel(ModelType.TEXT_LARGE, { prompt });
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return [];
    const parsed = JSON.parse(match[0]) as Record<string, unknown>[];
    return parsed
      .filter((row) => row.org && row.problem_signal)
      .map((row) => ({
        org: String(row.org).slice(0, 200),
        contact_hint: row.contact_hint ? String(row.contact_hint).slice(0, 200) : undefined,
        url: String(row.url || source.url).slice(0, 500),
        source_id: source.id,
        source_name: source.name,
        region: 'mx' as const,
        sector: source.sector,
        problem_signal: String(row.problem_signal).slice(0, 500),
        criteria_fit: (['high', 'medium', 'low', 'other_lab', 'none'].includes(
          String(row.criteria_fit),
        )
          ? String(row.criteria_fit)
          : 'medium') as AllianceLead['criteria_fit'],
        lab_hint: row.lab_hint ? String(row.lab_hint) : undefined,
      }));
  } catch (e) {
    logger.warn({ e, source: source.id }, 'lead extraction parse failed');
    return [];
  }
}

type StakeholderRow = {
  person_name: string;
  role: string;
  email_or_profile?: string;
  org_unit?: string;
  relevance: string;
};

async function extractStakeholdersFromPage(
  runtime: IAgentRuntime,
  source: AllianceSource,
  pageText: string,
): Promise<StakeholderRow[]> {
  if (!pageText || pageText.length < 80) return [];

  const prompt = `Eres analista OSINT de alianzas académicas (México). Fuente institucional: ${source.name} (${source.url}).

Extrae PERSONAS de contacto o decisión visibles en texto público (directores, coordinadores de posgrado, responsables de convocatorias, investigadores con cargo).

Reglas:
- Solo datos que aparezcan en el texto (no inventes).
- Máximo 8 personas por fuente.
- Si no hay nombres, devuelve [].
- No LinkedIn ni redes privadas; solo lo publicado en el sitio.

Texto:
"""
${pageText.slice(0, 14_000)}
"""

Responde SOLO JSON array:
[{
  "person_name": "Nombre Apellido",
  "role": "cargo o área",
  "email_or_profile": "email o URL de perfil institucional si aparece",
  "org_unit": "facultad/departamento/programa",
  "relevance": "por qué es relevante para piloto de software de investigación documental (CriterIA)"
}]`;

  try {
    const raw = await runtime.useModel(ModelType.TEXT_LARGE, { prompt });
    const parsed = parseJsonArray<StakeholderRow>(raw);
    if (!parsed) return [];
    return parsed.filter((r) => r.person_name && r.person_name.length > 2);
  } catch (e) {
    logger.warn({ e, source: source.id }, 'stakeholder extraction failed');
    return [];
  }
}

function parseJsonArray<T>(raw: string): T[] | null {
  const match = raw.match(/\[[\s\S]*\]/);
  if (!match) return null;
  const candidate = match[0];
  try {
    return JSON.parse(candidate) as T[];
  } catch {
    const repaired = candidate
      .replace(/,\s*]/g, ']')
      .replace(/,\s*}/g, '}')
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/'/g, '"');
    try {
      return JSON.parse(repaired) as T[];
    } catch {
      return null;
    }
  }
}

function stakeholderToLead(
  source: AllianceSource,
  person: StakeholderRow,
  now: string,
): AllianceLead {
  const org = person.org_unit
    ? `${source.name} — ${person.org_unit}`
    : source.name;
  const contact = [person.role, person.email_or_profile].filter(Boolean).join(' · ');
  return {
    id: newLeadId(),
    status: 'new',
    org: org.slice(0, 200),
    contact_hint: `${person.person_name}${contact ? ` — ${contact}` : ''}`.slice(0, 280),
    url: person.email_or_profile?.startsWith('http')
      ? person.email_or_profile.slice(0, 500)
      : source.url,
    source_id: source.id,
    source_name: source.name,
    region: 'mx',
    sector: source.sector,
    problem_signal: person.relevance.slice(0, 500),
    criteria_fit: 'high',
    lab_hint: 'criteria',
    createdAt: now,
    scannedAt: now,
  };
}

function dedupeKey(lead: { org: string; url: string }): string {
  return `${lead.org.toLowerCase().trim()}|${lead.url.toLowerCase().trim()}`;
}

function dedupeStakeholderKey(personName: string, sourceId: string): string {
  return `${personName.toLowerCase().trim()}|${sourceId}`;
}

export async function runP1StakeholderScan(runtime: IAgentRuntime): Promise<{
  sourcesScanned: number;
  peopleFound: number;
  leadsAdded: number;
  errors: string[];
  summary: string[];
}> {
  const catalog = await loadAllianceCatalog('mx');
  const p1 = getP1Sources(catalog.sources);
  const maxSources = Number(
    process.env.PERANTO_P1_PEOPLE_MAX_SOURCES ?? Math.min(p1.length, 5),
  );
  const sources = p1.slice(0, maxSources);
  const existing = await loadLeads();
  const orgKeys = new Set(existing.map(dedupeKey));
  const peopleKeys = new Set(
    existing.map((l) => dedupeStakeholderKey(l.contact_hint?.split(' — ')[0] ?? l.org, l.source_id)),
  );
  const now = new Date().toISOString();
  let leadsAdded = 0;
  let peopleFound = 0;
  const errors: string[] = [];
  const summary: string[] = [];

  for (const scored of sources) {
    const source = scored;
    try {
      logger.info({ source: source.id }, 'P1 stakeholder scan');
      const { text } = await pageTextForSource(runtime, source);
      const people = await extractStakeholdersFromPage(runtime, source, text);
      peopleFound += people.length;
      const lines: string[] = [];
      for (const person of people) {
        const pk = dedupeStakeholderKey(person.person_name, source.id);
        const lead = stakeholderToLead(source, person, now);
        const ok = dedupeKey(lead);
        if (peopleKeys.has(pk) || orgKeys.has(ok)) continue;
        peopleKeys.add(pk);
        orgKeys.add(ok);
        existing.unshift(lead);
        leadsAdded++;
        lines.push(`  – ${person.person_name} (${person.role})`);
      }
      if (lines.length > 0) {
        summary.push(`${source.name}:\n${lines.join('\n')}`);
      } else if (text.length < 80) {
        errors.push(`${source.id}: sin HTML útil (${text.length} chars)`);
      } else {
        summary.push(`${source.name}: sin nombres públicos en página (revisar manual o browser).`);
      }
    } catch (e) {
      errors.push(`${source.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  await saveLeads(existing);
  return { sourcesScanned: sources.length, peopleFound, leadsAdded, errors, summary };
}

export async function runMexicoAllianceScan(runtime: IAgentRuntime): Promise<{
  sourcesScanned: number;
  leadsAdded: number;
  errors: string[];
  diagnostics: ScanSourceDiag[];
}> {
  const catalog = await loadAllianceCatalog('mx');
  const maxSources = Number(process.env.PERANTO_ALLIANCE_SCAN_MAX_SOURCES ?? catalog.sources.length);
  const sources = catalog.sources.slice(0, maxSources);
  const existing = await loadLeads();
  const keys = new Set(existing.map(dedupeKey));
  const now = new Date().toISOString();
  let leadsAdded = 0;
  const errors: string[] = [];
  const diagnostics: ScanSourceDiag[] = [];
  const browserOn = isBrowserEnabled();

  for (const source of sources) {
    const diag: ScanSourceDiag = {
      sourceId: source.id,
      charsFetched: 0,
      leadsExtracted: 0,
      usedBrowser: false,
    };
    try {
      logger.info({ source: source.id, url: source.url }, 'Alliance scan: source');
      const { text, usedBrowser } = await pageTextForSource(runtime, source);
      diag.charsFetched = text.length;
      diag.usedBrowser = usedBrowser;
      let extracted = await extractLeadsFromPage(runtime, source, text);
      if (extracted.length === 0 && text.length >= 80) {
        extracted = fallbackLeadsFromSource(source, text);
      }
      diag.leadsExtracted = extracted.length;
      for (const row of extracted) {
        const key = dedupeKey(row);
        if (keys.has(key)) continue;
        keys.add(key);
        existing.unshift({
          ...row,
          id: newLeadId(),
          status: 'new',
          createdAt: now,
          scannedAt: now,
        });
        leadsAdded++;
      }
      if (text.length < 80) {
        errors.push(
          `${source.id}: solo ${text.length} chars (¿ENABLE_BROWSER_ALLIANCES=true? actual=${browserOn})`,
        );
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      diag.error = msg;
      errors.push(`${source.id}: ${msg}`);
      logger.warn({ e, source: source.id }, 'Alliance scan source error');
    }
    diagnostics.push(diag);
  }

  await saveLeads(existing);
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(
    SCAN_LOG_FILE,
    JSON.stringify({ at: now, sourcesScanned: sources.length, leadsAdded, errors, diagnostics }, null, 2),
    'utf8',
  );
  return { sourcesScanned: sources.length, leadsAdded, errors, diagnostics };
}

async function draftOutreach(
  runtime: IAgentRuntime,
  lead: AllianceLead,
): Promise<string> {
  const prompt = `Escribe SOLO el cuerpo de un email corto (español mexicano neutro, máx. 160 palabras).

CONTEXTO PERANTO (remitente real):
- Laboratorio Peranto (CDMX): investigación etnometodológica + software para problemas sociales/organizacionales.
- Producto: CriterIA — piloto trial: primer documento académico evaluado con agente (fuentes APA, sin pitch SaaS enterprise).
- NO escribas como si fueras empleado de la institución destino.

DESTINATARIO: ${lead.org}
Señal OSINT: ${lead.problem_signal.slice(0, 280)}
Encaje: ${lead.criteria_fit} · ${lead.lab_hint || 'criteria'}
Referencia: ${lead.url}

Reglas estrictas:
- Tú contactas DESDE Peranto HACIA ellos (explorar piloto colaborativo).
- Tono colega, conversación 30 min, sin hype IA ni crypto.
- Sin XML, sin <thought>, sin explicar instrucciones, sin meta-comentarios.
- Empieza directamente con "Hola" o "Estimado/a".`;

  const raw = await runtime.useModel(ModelType.TEXT_LARGE, { prompt });
  return sanitizeOutreachDraft(raw);
}

function dedupeLeadsByEmail(leads: AllianceLead[], max: number): AllianceLead[] {
  const out: AllianceLead[] = [];
  const seen = new Set<string>();
  for (const lead of leads) {
    const email = extractFirstEmail(lead.contact_hint);
    if (email && seen.has(email)) continue;
    if (email) seen.add(email);
    out.push(lead);
    if (out.length >= max) break;
  }
  return out;
}

const runMxAllianceScanAction: Action = {
  name: 'RUN_MX_ALLIANCE_SCAN',
  similes: [
    'ESCANEAR_ALIADOS',
    'BUSCAR_ALIADOS_MEXICO',
    'SCAN_MX',
    'PROSPECCION_MX',
    'ALLIANCE_SCAN',
  ],
  description:
    'Escanea TODAS las fuentes en config/alliance-sources-mx.json (Playwright/fetch) y guarda leads en cola. Requiere revisión humana antes de contactar.',

  validate: async () => false,

  handler: async (
    runtime: IAgentRuntime,
    _message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const result = await runMexicoAllianceScan(runtime);
    const thin = result.diagnostics.filter((d) => d.charsFetched < 400).length;
    const errLine =
      result.errors.length > 0 ? `\nAvisos:\n${result.errors.map((e) => `- ${e}`).join('\n')}` : '';
    const browserHint =
      thin > 0 && !isBrowserEnabled()
        ? `\n\n⚠ ${thin} fuente(s) con poco HTML — ENABLE_BROWSER_ALLIANCES=true, bun run browser:install y bun run browser:deps`
        : '';
    const response = chatReply(
      `Escaneo México: ${result.sourcesScanned} fuentes, ${result.leadsAdded} leads nuevos.\nDiagnóstico: .data/alliance-scan-last.json${errLine}${browserHint}\n\nSiguiente: pregunta "¿qué leads tenemos?"`,
    );
    await callback(response);
    return { text: response.text ?? '', success: true, data: result };
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: 'Escanea aliados en México' } },
      {
        name: 'Peranto Alianzas',
        content: {
          text: 'Barrí el catálogo MX y guardé leads nuevos para tu revisión.',
          actions: ['RUN_MX_ALLIANCE_SCAN'],
        },
      },
    ],
  ],
};

const listAllianceSourcesAction: Action = {
  name: 'LIST_ALLIANCE_SOURCES',
  similes: [
    'FUENTES',
    'CATALOGO_FUENTES',
    'LIST_SOURCES',
    'PRIORIDAD_FUENTES',
    'VER_FUENTES',
  ],
  description:
    'Lista el catálogo MX (config/alliance-sources-mx.json) con prioridad P1/P2/P3 y razón para CriterIA. Usar cuando preguntan qué fuentes hay o cómo priorizar.',

  validate: async () => false,

  handler: async (
    _runtime: IAgentRuntime,
    _message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const catalog = await loadAllianceCatalog('mx');
    const scored = catalog.sources.map(scoreAllianceSource);
    const leads = await loadLeads();
    const body = formatSourcesBrief(scored);
    const response = chatReply(
      `Catálogo México: ${scored.length} fuentes (${catalog.description ?? ''})\n${body}\n\nCola actual: ${leads.filter((l) => l.status === 'new' || l.status === 'reviewed').length} leads.\nSiguiente paso sugerido: RUN_MX_ALLIANCE_SCAN para convertir fuentes en leads.`,
    );
    await callback(response);
    return { text: response.text ?? '', success: true, data: { count: scored.length } };
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: '¿Qué fuentes tenemos y qué prioridad?' } },
      {
        name: 'Peranto Alianzas',
        content: {
          text: 'Catálogo con P1/P2/P3.',
          actions: ['LIST_ALLIANCE_SOURCES'],
        },
      },
    ],
  ],
};

const listAllianceLeadsAction: Action = {
  name: 'LIST_ALLIANCE_LEADS',
  similes: ['LEADS', 'VER_LEADS', 'ALIADOS_PENDIENTES', 'COLA_LEADS'],
  description: 'Lista leads de alianzas (estado new/reviewed) desde la cola local.',

  validate: async () => false,

  handler: async (
    _runtime: IAgentRuntime,
    message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const msg = userText(message);
    const contactsOnly = wantsLeadContacts(msg);
    const inst = extractInstitutionFilter(msg);
    let leads = (await loadLeads()).filter((l) => l.status === 'new' || l.status === 'reviewed');
    if (inst) {
      leads = leads.filter((l) => leadMatchesInstitution(l.org, l.source_name, inst));
    }
    if (contactsOnly) {
      leads = leads.filter(
        (l) =>
          (l.criteria_fit === 'high' || l.criteria_fit === 'medium') &&
          leadHasEmail(l.contact_hint),
      );
    }
    leads = sortLeadsForOutreach(leads);
    const lines =
      leads.length === 0
        ? [
            inst
              ? `No hay leads abiertos para ${institutionLabel(inst)}. Prueba "Buscar personas del P1" en esa institución.`
              : contactsOnly
                ? 'No hay leads con contacto/email en encaje alto/medio. Prueba "Buscar personas del P1" o revisa la cola completa con "¿qué leads?".'
                : 'No hay leads en cola.',
            '→ Ejecuta un escaneo MX o OSINT P1 para llenar la cola.',
          ]
        : leads.slice(0, 25).map((l) => {
            const contact = l.contact_hint ? `\n  Contacto: ${l.contact_hint}` : '';
            return `• [${l.criteria_fit}] ${l.id} — ${l.org} (${l.source_name})${contact}\n  ${l.problem_signal.slice(0, 120)}\n  ${l.url}`;
          });
    const header = inst
      ? `${leads.length} lead(s) ${institutionLabel(inst)}:`
      : contactsOnly
        ? `${leads.length} lead(s) con email (alta/media prioridad):`
        : `${leads.length} lead(s) en cola:`;
    const response = chatReply(`${header}\n${lines.join('\n')}`);
    await callback(response);
    return { text: response.text ?? '', success: true, data: { count: leads.length } };
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: '¿Qué aliados encontramos?' } },
      {
        name: 'Peranto Alianzas',
        content: { text: 'Te listo los leads en cola.', actions: ['LIST_ALLIANCE_LEADS'] },
      },
    ],
  ],
};

const draftAllianceOutreachAction: Action = {
  name: 'DRAFT_ALLIANCE_OUTREACH',
  similes: ['BORRADOR_CONTACTO', 'OUTREACH_ALIADO', 'PRIMER_CONTACTO'],
  description:
    'Genera borrador de primer contacto para un lead (menciona id lead_... u organización). No envía email.',

  validate: async () => false,

  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const text = userText(message);
    const allLeads = await loadLeads();
    const matches = findLeadsForDraft(text, allLeads);
    if (matches.length === 0) {
      const inst = extractInstitutionFilter(text);
      const response = chatReply(
        inst
          ? `No encontré leads abiertos para ${institutionLabel(inst)}. Pide "los de la UNAM" para ver la cola o "Buscar personas del P1".`
          : 'Indica el id (lead_…), la institución ("borrador para los de la UNAM") o el nombre de la organización.',
      );
      await callback(response);
      return { text: response.text ?? '', success: false };
    }

    const withEmail = matches.filter((l) => leadHasEmail(l.contact_hint));
    const pool = withEmail.length > 0 ? withEmail : matches;
    const toDraft = dedupeLeadsByEmail(pool, extractInstitutionFilter(text) ? 1 : 2);
    const blocks: string[] = [];
    for (const lead of toDraft) {
      const draft = await draftOutreach(runtime, lead);
      lead.outreach_draft = draft;
      lead.status = 'contact_drafted';
      const idx = allLeads.findIndex((l) => l.id === lead.id);
      if (idx >= 0) allLeads[idx] = lead;
      blocks.push(
        `### ${lead.org} (${lead.id})\n${lead.contact_hint ? `Para: ${lead.contact_hint}\n` : ''}---\n${draft}\n---`,
      );
    }
    await saveLeads(allLeads);

    const extra =
      matches.length > toDraft.length
        ? `\n\n_Otros ${matches.length - toDraft.length} en cola — pide otro borrador o un id concreto._`
        : '';
    const response = chatReply(
      `Borrador(es) listo(s) (${toDraft.length}). Revisa tono antes de enviar.\n\n${blocks.join('\n\n')}${extra}`,
    );
    await callback(response);
    return {
      text: response.text ?? '',
      success: true,
      data: { leadIds: toDraft.map((l) => l.id) },
    };
  },

  examples: [
    [
      {
        name: '{{name1}}',
        content: { text: 'Redacta primer contacto para el lead de la UNAM posgrado' },
      },
      {
        name: 'Peranto Alianzas',
        content: {
          text: 'Borrador listo para copiar; revisa tono antes de enviar.',
          actions: ['DRAFT_ALLIANCE_OUTREACH'],
        },
      },
    ],
  ],
};

function parseUrlFromText(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"')]+/i);
  return m ? m[0].replace(/[.,;]+$/, '') : null;
}

function parseSectorFromText(text: string): string {
  const t = text.toLowerCase();
  if (/osc|ong|sociedad civil|cemefi/.test(t)) return 'osc';
  if (/cívic|civic|lab-?cd|datos/.test(t)) return 'civico';
  if (/gobierno|gob\.mx|cdmx/.test(t)) return 'gobierno';
  if (/investig|conahcyt|snii/.test(t)) return 'investigacion';
  return 'academia';
}

const addAllianceSourceAction: Action = {
  name: 'ADD_ALLIANCE_SOURCE',
  similes: ['ANADIR_FUENTE', 'NUEVA_FUENTE', 'REGISTRAR_FUENTE'],
  description:
    'Añade una URL pública al catálogo config/alliance-sources-mx.json (cuando no tienes fuentes propias aún). Uso: "añade fuente https://... sector academia".',

  validate: async () => false,

  handler: async (
    _runtime: IAgentRuntime,
    message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const text = (message.content.text as string) ?? '';
    const url = parseUrlFromText(text);
    if (!url) {
      const response = chatReply('Pega una URL https://... para registrar la fuente.');
      await callback(response);
      return { text: response.text ?? '', success: false };
    }

    const catalog = await loadAllianceCatalog('mx');
    if (catalog.sources.some((s) => s.url.replace(/\/$/, '') === url.replace(/\/$/, ''))) {
      const response = chatReply(`Esa URL ya está en el catálogo MX.`);
      await callback(response);
      return { text: response.text ?? '', success: true };
    }

    let name = slugFromUrl(url);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { 'User-Agent': 'PerantoAlianzas/1.0' },
        signal: AbortSignal.timeout(12_000),
      });
      const html = await res.text();
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleMatch) name = titleMatch[1].trim().slice(0, 120);
    } catch {
      /* usar slug */
    }

    let id = slugFromUrl(url);
    const existingIds = new Set(catalog.sources.map((s) => s.id));
    if (existingIds.has(id)) id = `${id}_${Date.now().toString(36).slice(-4)}`;

    const entry: AllianceSource = {
      id,
      name,
      url,
      sector: parseSectorFromText(text),
      use_browser: true,
      notes: 'Añadida desde chat',
    };
    catalog.sources.push(entry);
    await saveAllianceCatalog(catalog, 'mx');

    const response = chatReply(
      `Fuente registrada (${catalog.sources.length} en catálogo MX):\n- ${entry.name}\n- ${entry.url}\n- sector: ${entry.sector}\n\nCuando quieras: RUN_MX_ALLIANCE_SCAN`,
    );
    await callback(response);
    return { text: response.text ?? '', success: true, data: { sourceId: entry.id } };
  },

  examples: [
    [
      {
        name: '{{name1}}',
        content: {
          text: 'Añade fuente https://www.miuniversidad.edu.mx/investigacion sector academia',
        },
      },
      {
        name: 'Peranto Alianzas',
        content: {
          text: 'URL guardada en el catálogo. Luego puedes escanear.',
          actions: ['ADD_ALLIANCE_SOURCE'],
        },
      },
    ],
  ],
};

const allianceProductFitAction: Action = {
  name: 'ALLIANCE_PRODUCT_FIT',
  similes: ['PRODUCT_FIT', 'LAB_FIT', 'ENCaje_PRODUCTO', 'CRITERIA_FIT'],
  description:
    'Explica para qué producto Peranto (CriterIA, Lumo, etc.) encajan los leads en cola — sin volver a listar toda la cola.',

  validate: async () => false,

  handler: async (
    _runtime: IAgentRuntime,
    message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const leads = await loadLeads();
    const msg = userText(message);
    const mode = wantsRecommendations(msg)
      ? 'recommendations'
      : wantsHighCriteriaAnalysis(msg)
        ? 'high_criteria'
        : wantsCriteriaBusinessQuestion(msg)
          ? 'criteria_readiness'
          : 'all';
    const text =
      mode === 'recommendations'
        ? buildAllianceRecommendations(leads)
        : mode === 'high_criteria'
          ? buildHighLeadsCriteriaAnalysis(leads)
          : mode === 'criteria_readiness'
            ? buildCriteriaReadinessReport(leads)
            : buildAllianceProductFitReport(leads);
    const response = chatReply(text);
    await callback(response);
    return { text, success: true, data: { leadCount: leads.length, mode } };
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: '¿Para qué producto nos sirven estos leads?' } },
      {
        name: 'Peranto Alianzas',
        content: { text: 'Te mapeo encaje por lab.', actions: ['PROSPECTION_DISPATCH'] },
      },
    ],
  ],
};

const allianceBiBriefingAction: Action = {
  name: 'ALLIANCE_BI_BRIEFING',
  similes: ['BI_BRIEFING', 'DASHBOARD', 'STATUS', 'PANORAMA'],
  description:
    'Inteligencia de negocios: panorama de fuentes, cola de leads y siguientes pasos de prospección OSINT (usar en hola / qué tenemos).',

  validate: async () => false,

  handler: async (
    _runtime: IAgentRuntime,
    _message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const leads = await loadLeads();
    const text = await buildAllianceBiBriefing(leads);
    const response = chatReply(text);
    await callback(response);
    return { text, success: true, data: { leadCount: leads.length } };
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: 'hola, qué tenemos?' } },
      {
        name: 'Peranto Alianzas',
        content: { text: 'Panorama listo.', actions: ['ALLIANCE_BI_BRIEFING'] },
      },
    ],
  ],
};

const scanP1StakeholdersAction: Action = {
  name: 'SCAN_P1_STAKEHOLDERS',
  similes: ['P1_PERSONAS', 'CONTACTOS_P1', 'DECISORES_P1', 'OSINT_PERSONAS'],
  description:
    'OSINT en fuentes P1: extrae personas/cargos/contactos públicos y los guarda como leads (máx PERANTO_P1_PEOPLE_MAX_SOURCES fuentes por corrida).',

  validate: async () => false,

  handler: async (
    runtime: IAgentRuntime,
    _message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const result = await runP1StakeholderScan(runtime);
    const peopleBlock =
      result.summary.length > 0
        ? `\n\nPersonas detectadas:\n${result.summary.join('\n\n')}`
        : '';
    const errLine =
      result.errors.length > 0 ? `\n\nAvisos:\n${result.errors.map((e) => `- ${e}`).join('\n')}` : '';
    const response = chatReply(
      `OSINT P1: ${result.sourcesScanned} fuentes, ${result.peopleFound} personas leídas, ${result.leadsAdded} leads nuevos en cola.${peopleBlock}${errLine}\n\nRevisa con "¿qué leads tenemos?" o DRAFT_ALLIANCE_OUTREACH para un lead_…`,
    );
    await callback(response);
    return { text: response.text ?? '', success: true, data: result };
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: 'Buscar personas de importancia del P1' } },
      {
        name: 'Peranto Alianzas',
        content: { text: 'Escaneo decisores P1.', actions: ['SCAN_P1_STAKEHOLDERS'] },
      },
    ],
  ],
};

const prospectionDispatchAction: Action = {
  name: 'PROSPECTION_DISPATCH',
  similes: [
    'LEAD_GEN',
    'OSINT',
    'PROSPECCION',
    'DISPATCH',
    'PROPTION_DISPATCH',
    'PROSPECCION_DISPATCH',
  ],
  description:
    'Única entrada: briefing BI, fuentes P1/P2/P3, leads, escaneo MX, personas P1, URL, borrador.',

  validate: async () => true,

  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    state: State,
    options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const userMsg = userText(message);
    const intent = resolveProspectionIntent(userMsg);
    const routed = intentToActionName(intent);
    logger.info(
      { intent, routed, userPreview: userMsg.slice(0, 160) },
      'PROSPECTION_DISPATCH',
    );
    const runners: Record<ProspectionIntent, Action> = {
      briefing: allianceBiBriefingAction,
      sources: listAllianceSourcesAction,
      leads: listAllianceLeadsAction,
      product_fit: allianceProductFitAction,
      scan: runMxAllianceScanAction,
      scan_p1_people: scanP1StakeholdersAction,
      add_source: addAllianceSourceAction,
      draft: draftAllianceOutreachAction,
    };
    const action = runners[intent];
    if (message.content && typeof message.content === 'object') {
      message.content.source = 'client_chat';
    }
    const wrapped = wrapChatCallback(runtime, message, async (content) => {
      const out = await callback(content);
      if (typeof content.text === 'string' && content.text.trim()) {
        await maybePublishChatReply(runtime, message, content.text);
      }
      return out;
    });
    return action.handler(runtime, message, state, options, wrapped);
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: '¿Qué fuentes tenemos y qué prioridad?' } },
      {
        name: 'Peranto Alianzas',
        content: { text: 'Listo.', actions: ['PROSPECTION_DISPATCH'] },
      },
    ],
    [
      { name: '{{name1}}', content: { text: 'hola, qué tenemos?' } },
      {
        name: 'Peranto Alianzas',
        content: {
          text: 'Te muestro el panorama.',
          actions: ['PROSPECTION_DISPATCH'],
        },
      },
    ],
    [
      { name: '{{name1}}', content: { text: '¿Qué leads tenemos?' } },
      {
        name: 'Peranto Alianzas',
        content: { text: 'Reviso cola.', actions: ['PROSPECTION_DISPATCH'] },
      },
    ],
    [
      { name: '{{name1}}', content: { text: 'Escanear catálogo México' } },
      {
        name: 'Peranto Alianzas',
        content: { text: 'Inicio escaneo.', actions: ['PROSPECTION_DISPATCH'] },
      },
    ],
  ],
};

const prospectionIntentProvider: Provider = {
  name: 'PROSPECTION_INTENT',
  description: 'Routing determinístico vía PROSPECTION_DISPATCH.',
  get: async (_runtime, message) => {
    const intent = resolveProspectionIntent(userText(message));
    const action = intentToActionName(intent);
    if (!action) {
      return { text: '', values: {}, data: {} };
    }
    return {
      text: `Usa PROSPECTION_DISPATCH (internamente → ${action}). No REPLY. Sin presentación.`,
      values: { suggestedAction: 'PROSPECTION_DISPATCH', routed: action },
      data: { intent, action },
    };
  },
};

const alliancesPlugin = {
  name: 'peranto-alliances',
  description: 'Prospección de aliados México: escaneo de fuentes públicas y cola de leads',
  providers: [prospectionIntentProvider],
  events: {
    [EventType.RUN_STARTED]: [
      async ({ runtime, entityId, roomId }) => {
        if (entityId && roomId) {
          await ensureDmWorldForUser(runtime, entityId, roomId);
        }
      },
    ],
  },
  async init() {
    await mkdir(DATA_DIR, { recursive: true });
    logger.info('Peranto alliances plugin initialized');
  },
  routes: (() => {
    type Res = { json: (v: unknown) => void };
    const handleLeads = async (_req: unknown, res: Res) => {
      const leads = await loadLeads();
      res.json({
        leads: leads.filter((l) => l.status === 'new' || l.status === 'reviewed'),
        count: leads.length,
      });
    };
    return [
      {
        name: 'alliances-leads',
        path: '/leads',
        public: true,
        type: 'GET' as const,
        handler: handleLeads,
      },
    ];
  })(),
  actions: [
    prospectionDispatchAction,
    allianceProductFitAction,
    scanP1StakeholdersAction,
    listAllianceSourcesAction,
    listAllianceLeadsAction,
    runMxAllianceScanAction,
    addAllianceSourceAction,
    draftAllianceOutreachAction,
  ],
};

export default alliancesPlugin;
