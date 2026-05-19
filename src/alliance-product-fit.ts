/** Mapeo leads → producto Peranto / lab (sin LLM). */

type LeadRow = {
  id?: string;
  org: string;
  criteria_fit: string;
  lab_hint?: string;
  sector: string;
  problem_signal: string;
  contact_hint?: string;
  status: string;
};

const LAB_COPY: Record<string, { name: string; pitch: string }> = {
  criteria: {
    name: 'CriterIA',
    pitch: 'Piloto trial + primer documento (redacción/investigación académica). Métrica norte en México.',
  },
  lumo: {
    name: 'Lumo',
    pitch: 'PoC — útil si el ángulo es datos, flujos o herramientas digitales en investigación.',
  },
  yohualli: {
    name: 'Yohualli',
    pitch: 'Experiment — trazabilidad / attestations cuando el aliado habla de evidencia verificable.',
  },
  andino: {
    name: 'Andino Wallet',
    pitch: 'Experiment — referencia Chile; en outreach MX solo como evidencia de lab, no mercado activo.',
  },
  emergency: {
    name: 'Emergency Wallet',
    pitch: 'Experiment — casos de respuesta rápida / OSC en contexto de crisis.',
  },
  aura: { name: 'Aura Wallet', pitch: 'Experiment — wallet PWA.' },
  auradid: { name: 'AuraDID', pitch: 'Experiment — identidad.' },
  kume: { name: 'Küme', pitch: 'Experiment — PWA comunitaria.' },
  eval: {
    name: 'CriterIA (ángulo evaluación)',
    pitch: 'Gobierno CDMX / políticas públicas — mismo producto, mensaje de investigación aplicada y documentación.',
  },
  outreach: {
    name: 'Revisar manualmente',
    pitch: 'Señal OSINT débil o sin email; enriquecer con "Buscar personas P1" antes de contactar.',
  },
};

function hasEmail(contact?: string): boolean {
  return !!contact && /@/.test(contact);
}

function inferLab(lead: LeadRow): string {
  const hint = lead.lab_hint?.toLowerCase().trim();
  if (hint && LAB_COPY[hint]) return hint;

  const blob = `${lead.org} ${lead.problem_signal} ${lead.sector}`.toLowerCase();

  if (lead.criteria_fit === 'low' && /señal osint|extracto:/i.test(lead.problem_signal)) {
    return 'outreach';
  }
  if (lead.sector === 'gobierno' || /políticas\s+públicas|evaluaci[oó]n.*cdmx/i.test(blob)) {
    return 'eval';
  }
  if (/datos|cívic|digital|infoactivismo|seguridad\s+digital/i.test(blob)) {
    return 'lumo';
  }
  if (lead.sector === 'academia' || lead.sector === 'investigacion') {
    return 'criteria';
  }
  if (lead.sector === 'osc' || lead.sector === 'civico') {
    return 'lumo';
  }
  return 'criteria';
}

export function buildAllianceProductFitReport(leads: LeadRow[]): string {
  const open = leads.filter((l) => l.status === 'new' || l.status === 'reviewed');
  if (open.length === 0) {
    return 'No hay leads en cola. Ejecuta un escaneo MX o OSINT P1 antes de mapear productos.';
  }

  const buckets = new Map<string, LeadRow[]>();
  for (const lead of open) {
    const lab = inferLab(lead);
    const list = buckets.get(lab) ?? [];
    list.push(lead);
    buckets.set(lab, list);
  }

  const order = ['criteria', 'eval', 'lumo', 'yohualli', 'outreach', 'andino', 'emergency', 'aura', 'auradid', 'kume'];
  const lines: string[] = [
    '🎯 **Encaje producto Peranto — cola de alianzas (México)**',
    '',
    `Analizados **${open.length}** leads abiertos. Prioridad comercial: **CriterIA** en academia/posgrado/investigación; el resto del lab es secundario salvo ángulo claro.`,
    '',
  ];

  for (const key of order) {
    const group = buckets.get(key);
    if (!group?.length) continue;
    const meta = LAB_COPY[key] ?? { name: key, pitch: '' };
    const withEmail = group.filter((l) => hasEmail(l.contact_hint)).length;
    lines.push(`### ${meta.name} (${group.length} leads, ${withEmail} con email)`);
    lines.push(meta.pitch);
    const top = group
      .slice()
      .sort((a, b) => fitRank(a.criteria_fit) - fitRank(b.criteria_fit))
      .slice(0, 6);
    for (const l of top) {
      const mail = hasEmail(l.contact_hint) ? ` · ${extractEmail(l.contact_hint!)}` : '';
      lines.push(`• [${l.criteria_fit}] ${l.org.slice(0, 70)}${mail}`);
    }
    if (group.length > 6) {
      lines.push(`• … y ${group.length - 6} más en esta categoría.`);
    }
    lines.push('');
  }

  const criteriaCount = (buckets.get('criteria')?.length ?? 0) + (buckets.get('eval')?.length ?? 0);
  const weak = buckets.get('outreach')?.length ?? 0;
  lines.push(
    '**Lectura rápida:**',
    `• **${criteriaCount}** oportunidades encajan con **CriterIA** (incl. gobierno/evaluación aplicada).`,
    `• **${weak}** leads son señal débil — conviene otro barrido o personas P1 antes de escribir.`,
    '',
    '**Siguiente paso:** elige 2–3 con email en CriterIA y pide *"borrador para lead_…"*; o *"Buscar personas del P1"* en UNAM/CONAHCYT para poner nombre a coordinadores.',
  );

  return lines.join('\n');
}

function fitRank(fit: string): number {
  if (fit === 'high') return 0;
  if (fit === 'medium') return 1;
  if (fit === 'low') return 2;
  return 3;
}

function extractEmail(contact: string): string {
  const m = contact.match(/[\w.+-]+@[\w.-]+\.\w+/);
  return m ? m[0] : contact.slice(0, 40);
}

const SECTOR_LABEL: Record<string, string> = {
  academia: 'Universidades y posgrado',
  investigacion: 'Investigación y convocatorias',
  osc: 'OSC / filantropía',
  civico: 'Datos cívicos y tecnología social',
  gobierno: 'Gobierno / evaluación pública',
};

function sectorNarrative(sector: string): string {
  switch (sector) {
    case 'academia':
    case 'investigacion':
      return 'Producen tesis, artículos y reportes con exigencia de citas y revisión por pares. **CriterIA** encaja como piloto: primer documento en trial, evaluación de calidad académica y bitácora de fuentes (APA), sin pitch de suite legal enterprise.';
    case 'gobierno':
      return 'Mandan evaluación de políticas y evidencia documental. Mismo producto con mensaje de **investigación aplicada** y trazabilidad de fuentes, no venta SaaS genérica.';
    case 'osc':
    case 'civico':
      return 'Trabajan evidencia, datos y programas sociales. CriterIA puede servir para informes y memorias con rigor; prioridad menor que posgrado/investigación salvo que busquen evaluación documental explícita.';
    default:
      return 'Revisar señal OSINT; encaje CriterIA depende de si su dolor es redacción/investigación documental.';
  }
}

function criteriaPitchForLead(lead: LeadRow): string {
  const blob = `${lead.org} ${lead.problem_signal}`.toLowerCase();
  if (/posgrado|maestría|doctorado|tesis|convocatoria|investigaci[oó]n|repositorio|ciencia\s+abierta/i.test(blob)) {
    return 'Trial quincenal: subir primer borrador y correr evaluación con el agente (métrica de activación).';
  }
  if (/políticas\s+públicas|evaluaci[oó]n/i.test(blob)) {
    return 'Ángulo: informe evaluativo con procedencia de fuentes y revisión asistida.';
  }
  if (/datos|digital|cívic/i.test(blob)) {
    return 'Ángulo secundario: rigor documental en informes; si no hay dolor de redacción académica, priorizar otros leads.';
  }
  return 'Explorar si tienen flujo de escritura académica o legal interna antes de outreach.';
}

/** Informe analítico solo leads [high] — sin menú de comandos. */
export function buildHighLeadsCriteriaAnalysis(leads: LeadRow[]): string {
  const open = leads.filter(
    (l) =>
      (l.status === 'new' || l.status === 'reviewed') &&
      l.criteria_fit === 'high',
  );
  if (open.length === 0) {
    return 'No hay leads con encaje **high** en cola. Pide "¿qué leads?" o escanea de nuevo con personas P1.';
  }

  const withEmail = open.filter((l) => hasEmail(l.contact_hint));
  const bySector = new Map<string, LeadRow[]>();
  for (const lead of open) {
    const s = lead.sector || 'academia';
    const list = bySector.get(s) ?? [];
    list.push(lead);
    bySector.set(s, list);
  }

  const lines: string[] = [
    `## Análisis leads [high] × CriterIA`,
    '',
    `Hay **${open.length}** oportunidades con encaje alto (${withEmail.length} con email usable). Abajo: a qué se dedican por sector y cómo encaja el piloto **CriterIA** (trial + primer documento evaluado).`,
    '',
  ];

  const sectorOrder = ['academia', 'investigacion', 'gobierno', 'osc', 'civico'];
  for (const sector of sectorOrder) {
    const group = bySector.get(sector);
    if (!group?.length) continue;
    lines.push(`### ${SECTOR_LABEL[sector] ?? sector} (${group.length})`);
    lines.push(sectorNarrative(sector));
    lines.push('');
    const sorted = group
      .slice()
      .sort((a, b) => (hasEmail(b.contact_hint) ? 1 : 0) - (hasEmail(a.contact_hint) ? 1 : 0))
      .slice(0, 8);
    for (const l of sorted) {
      const mail = hasEmail(l.contact_hint)
        ? ` · ${extractEmail(l.contact_hint!)}`
        : ' · sin email (solo "Directorio" — enriquecer con OSINT P1)';
      lines.push(`**${l.org.slice(0, 85)}**${mail}`);
      lines.push(`  Qué hacen: ${l.problem_signal.slice(0, 160).replace(/\s+/g, ' ')}…`);
      lines.push(`  CriterIA: ${criteriaPitchForLead(l)}`);
      lines.push('');
    }
    if (group.length > 8) {
      lines.push(`_+${group.length - 8} más en este sector — pide "correos de alta prioridad" o filtra por universidad._`);
      lines.push('');
    }
  }

  lines.push(
    '**Prioridad de contacto (3 sugeridos):**',
    '1. **UNAM DGAPA / posgrado** — dgapaweb@dgapa.unam.mx (convocatorias y formación investigadora).',
    '2. **UGTO DAIP / CIIC / CAPP** — daip@, ciic@, capp@ugto.mx (investigación formalizada).',
    '3. **Chapingo DGIP** — relacionespublicas@chapingo.mx (transferencia y proyectos).',
    '',
    'OSC (CEMEFI, Codeando, SocialTIC) son útiles para alianzas de datos/evidencia; para métrica CriterIA prioriza primero las tres universidades arriba.',
    '',
    'Siguiente paso concreto: *"borrador para lead_1779085908114_2r5ta"* (o el id que elijas).',
  );

  return lines.join('\n');
}

/** Respuesta a "listos para CriterIA / alianzas o ventas / cómo encaja el proyecto". */
export function buildCriteriaReadinessReport(leads: LeadRow[]): string {
  const open = leads.filter((l) => l.status === 'new' || l.status === 'reviewed');
  const criteriaReady = open.filter(
    (l) =>
      (l.criteria_fit === 'high' || l.criteria_fit === 'medium') &&
      (l.sector === 'academia' || l.sector === 'investigacion' || inferLab(l) === 'criteria'),
  );
  const withEmail = criteriaReady.filter((l) => hasEmail(l.contact_hint));
  const allianceTrack = criteriaReady.filter(
    (l) => l.sector !== 'gobierno' && !/venta|saas|enterprise/i.test(l.problem_signal),
  );
  const evalTrack = open.filter((l) => l.sector === 'gobierno' || inferLab(l) === 'eval');

  const lines: string[] = [
    '## Leads listos para CriterIA — lectura de negocio',
    '',
    '**¿Alianzas o ventas?** Estos contactos van por **alianzas estratégicas**: piloto trial + primer documento evaluado (métrica de activación en México). No es venta SaaS masiva ni pipeline comercial tipo Growth; es exploración institucional con coordinadores de posgrado, investigación o programas.',
    '',
    `En cola hay **${open.length}** leads abiertos. Para CriterIA hoy consideramos **listos** (encaje alto/medio + ángulo academia/investigación): **${criteriaReady.length}**, de los cuales **${withEmail.length}** tienen email para primer contacto.`,
    '',
    '### Cómo encajan con el proyecto Peranto',
    '• **CriterIA** = copiloto de redacción/investigación con evaluación de calidad y fuentes (APA). El piloto mide si suben un borrador y obtienen feedback útil en ~2 semanas.',
    '• **Alianzas** = universidades, CONAHCYT, DGAPA, posgrado — donde vive la métrica norte.',
    '• **Ventas** (Growth) = otro agente/canal; aquí solo señalamos si un lead es claramente comercial (casi ninguno en esta cola).',
    '',
  ];

  if (withEmail.length === 0) {
    lines.push(
      'Aún no hay emails claros en los mejores encajes — prioriza *"Buscar personas del P1"* en UNAM/CONAHCYT antes de escribir.',
    );
  } else {
    lines.push('### Contacto prioritario (con email)');
    const top = withEmail
      .slice()
      .sort((a, b) => fitRank(a.criteria_fit) - fitRank(b.criteria_fit))
      .slice(0, 8);
    for (const l of top) {
      lines.push(
        `• [${l.criteria_fit}] **${l.org.slice(0, 75)}** · ${extractEmail(l.contact_hint!)}`,
      );
      lines.push(`  Encaje: ${criteriaPitchForLead(l)}`);
    }
    if (withEmail.length > 8) {
      lines.push(`• _+${withEmail.length - 8} más con email — pide "correos importantes" o "los de la UNAM"._`);
    }
  }

  lines.push(
    '',
    `**Track alianzas** (universidades/OSC investigación): **${allianceTrack.length}** · **Track evaluación/gobierno** (mismo producto, mensaje aplicado): **${evalTrack.length}**.`,
    '',
    '**Siguiente paso:** di *"los de la UNAM"* para filtrar, *"analizar los high"* para detalle sectorial, o *"borrador para los de la UNAM"* para redactar el primer correo al mejor lead con email.',
  );

  return lines.join('\n');
}

function scoreForRecommendation(lead: LeadRow): number {
  let score = fitRank(lead.criteria_fit) === 0 ? 40 : fitRank(lead.criteria_fit) === 1 ? 25 : 5;
  if (hasEmail(lead.contact_hint)) score += 35;
  if (lead.sector === 'academia' || lead.sector === 'investigacion') score += 20;
  const blob = `${lead.org} ${lead.problem_signal}`.toLowerCase();
  if (/unam|dgapa|posgrado|papiit|investigaci[oó]n|convocatoria/.test(blob)) score += 15;
  if (/ugto|chapingo|daip|ciic/.test(blob)) score += 12;
  if (/cemefi|codeando|socialtic|datos\s+c[ií]vic/.test(blob)) score -= 8;
  return score;
}

/** Top contactos sugeridos — respuesta a "¿cuáles recomiendas ir?". */
export function buildAllianceRecommendations(leads: LeadRow[]): string {
  const open = leads.filter((l) => l.status === 'new' || l.status === 'reviewed');
  const candidates = open
    .filter((l) => l.criteria_fit === 'high' || l.criteria_fit === 'medium')
    .map((l) => ({ lead: l, score: scoreForRecommendation(l) }))
    .sort((a, b) => b.score - a.score);

  const lines: string[] = [
    '## Recomendación de contacto (CriterIA — México)',
    '',
    'Priorizo **universidades con email directo** y piloto trial + primer documento. OSC/datos cívicos son alianzas secundarias para la métrica norte.',
    '',
  ];

  const top = candidates.slice(0, 8);
  if (top.length === 0) {
    lines.push('No hay leads con encaje suficiente. Ejecuta escaneo MX u OSINT personas P1.');
    return lines.join('\n');
  }

  let n = 1;
  const seenEmails = new Set<string>();
  for (const { lead: l } of top) {
    const mail = hasEmail(l.contact_hint) ? extractEmail(l.contact_hint!) : null;
    if (mail && seenEmails.has(mail)) continue;
    if (mail) seenEmails.add(mail);
    const mailStr = mail ? ` · **${mail}**` : ' · sin email';
    lines.push(`**${n}. ${l.org.slice(0, 72)}**${mailStr}`);
    lines.push(`   Por qué: ${criteriaPitchForLead(l)}`);
    if (l.id) lines.push(`   Id: \`${l.id}\``);
    lines.push('');
    n++;
    if (n > 5) break;
  }

  lines.push(
    '**Orden sugerido esta semana:**',
    '1. **UNAM DGAPA** (`dgapaweb@dgapa.unam.mx`) — un solo hilo; puerta PAPIIT o SIJA (no 6 correos al mismo buzón).',
    '2. **UGTO DAIP** (`daip@ugto.mx`) — investigación/posgrado formalizado.',
    '3. **Chapingo DGIP** (`relacionespublicas@chapingo.mx`) — convocatorias DTT.',
    '',
    'CEMEFI/Codeando: red útil, no métrica CriterIA trial.',
    '',
    'Siguiente: *"borrador para los de la UNAM"* o *"borrador para lead_…"* con el id de arriba.',
  );

  return lines.join('\n');
}
