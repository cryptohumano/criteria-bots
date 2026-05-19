import type { AllianceSource } from './alliance-sources.ts';

export type SourcePriority = 'P1' | 'P2' | 'P3';

export type ScoredSource = AllianceSource & {
  priority: SourcePriority;
  rationale: string;
};

const P1_IDS = new Set([
  'unam_posgrado',
  'unam_dgapa',
  'uam_investigacion',
  'ipn',
  'colmex',
  'cide',
  'conahcyt_convocatorias',
  'snii',
  'itesm_investigacion',
]);

const P2_IDS = new Set([
  'anuies',
  'conahcyt',
  'sep',
  'uam',
  'udg_investigacion',
  'chapingo_dgips',
  'uaeh_colpos',
]);

/** P1 = encaje directo CriterIA (posgrado, investigación documental, convocatorias). */
export function scoreAllianceSource(source: AllianceSource): ScoredSource {
  if (P1_IDS.has(source.id)) {
    return {
      ...source,
      priority: 'P1',
      rationale:
        'Alta: decisores de investigación/posgrado o convocatorias con encaje trial + primer documento.',
    };
  }
  if (P2_IDS.has(source.id)) {
    return {
      ...source,
      priority: 'P2',
      rationale:
        'Media: federación o portal institucional; útil para contexto y derivar contacto interno.',
    };
  }
  if (source.sector === 'civico' || source.sector === 'osc') {
    return {
      ...source,
      priority: 'P3',
      rationale:
        'Exploratoria: innovación cívica/OSC; aliado posible pero menos directo para CriterIA académico.',
    };
  }
  if (source.sector === 'gobierno') {
    return {
      ...source,
      priority: 'P2',
      rationale: 'Media: programa público; evaluar mandato y ventana de convocatoria.',
    };
  }
  return {
    ...source,
    priority: 'P3',
    rationale: 'Exploratoria: revisar señal en escaneo antes de priorizar outreach.',
  };
}

export function getP1Sources(sources: AllianceSource[]): ScoredSource[] {
  return sources.map(scoreAllianceSource).filter((s) => s.priority === 'P1');
}

export function formatSourcesBrief(sources: ScoredSource[]): string {
  const byP = { P1: [] as ScoredSource[], P2: [] as ScoredSource[], P3: [] as ScoredSource[] };
  for (const s of sources) byP[s.priority].push(s);

  const block = (label: string, items: ScoredSource[]) => {
    if (items.length === 0) return '';
    const lines = items.map(
      (s) =>
        `• [${s.sector}] ${s.name} (${s.priority})\n  ${s.url}\n  → ${s.rationale}${s.notes ? `\n  nota: ${s.notes}` : ''}`,
    );
    return `\n${label} (${items.length})\n${lines.join('\n')}`;
  };

  return [
    block('P1 — prioridad alta (escanear primero si el tiempo es limitado)', byP.P1),
    block('P2 — prioridad media', byP.P2),
    block('P3 — exploratoria', byP.P3),
  ]
    .filter(Boolean)
    .join('\n');
}
