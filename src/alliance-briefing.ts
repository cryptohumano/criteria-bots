import { loadAllianceCatalog } from './alliance-sources.ts';
import { getP1Sources } from './source-priority.ts';

type LeadRow = {
  status: string;
  criteria_fit: string;
  org: string;
  contact_hint?: string;
};

export async function buildAllianceBiBriefing(leads: LeadRow[]): Promise<string> {
  const catalog = await loadAllianceCatalog('mx');
  const p1 = getP1Sources(catalog.sources);
  const open = leads.filter((l) => l.status === 'new' || l.status === 'reviewed');
  const high = open.filter((l) => l.criteria_fit === 'high');
  const withContact = open.filter((l) => l.contact_hint && l.contact_hint.length > 8);

  const lines: string[] = [
    '📊 **Inteligencia de alianzas — México (CriterIA)**',
    '',
    `• Catálogo: **${catalog.sources.length}** fuentes (${p1.length} P1 alta prioridad)`,
    `• Cola: **${open.length}** leads abiertos (${high.length} encaje alto, ${withContact.length} con nombre/cargo)`,
    '',
  ];

  if (open.length === 0) {
    lines.push(
      '**Oportunidad ahora:** la cola está vacía — el siguiente movimiento con más retorno suele ser OSINT de **personas P1** (coordinadores posgrado, convocatorias CONAHCYT, DGAPA UNAM).',
      '',
      '→ Di: *"Buscar personas de importancia del P1"* y te lleno la cola con decisores públicos.',
      '→ O: *"Escanear catálogo México"* para señales institucionales en las 22 fuentes.',
    );
  } else {
    lines.push('**Top en cola:**');
    for (const l of open.slice(0, 5)) {
      const c = l.contact_hint ? ` · ${l.contact_hint.slice(0, 60)}` : '';
      lines.push(`• [${l.criteria_fit}] ${l.org}${c}`);
    }
    if (withContact.length > 0) {
      lines.push('', '→ Siguiente paso: elige un lead y pide *"borrador para lead_…"* para primer contacto.');
    } else {
      lines.push('', '→ Enriquece con *"Buscar personas del P1"* para poner nombres a los leads.');
    }
  }

  lines.push(
    '',
    'Pregunta en lenguaje natural: correos prioritarios, leads UNAM, encaje CriterIA, borrador de contacto, o personas del P1.',
  );

  return lines.join('\n');
}
