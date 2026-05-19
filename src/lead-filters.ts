/** Normalización y filtros NL para la cola de leads. */

export function normalizeUserText(text: string): string {
  return text
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\bl\s+a\s+/gi, 'la ')
    .replace(/\s+/g, ' ')
    .trim();
}

const INSTITUTION_PATTERNS: { key: string; re: RegExp; label: string }[] = [
  { key: 'unam', re: /\bunam\b|dgapa|posgrado\.unam|secihti/i, label: 'UNAM' },
  { key: 'ipn', re: /\bipn\b|polit[eé]cnico/i, label: 'IPN' },
  { key: 'uam', re: /\buam\b|metropolitana|investigacion\.uam/i, label: 'UAM' },
  { key: 'ugto', re: /\bugto\b|guanajuato/i, label: 'UGTO' },
  { key: 'tec', re: /\btec\b|monterrey|itesm/i, label: 'Tec de Monterrey' },
  { key: 'colmex', re: /\bcolmex\b|colegio de m[eé]xico/i, label: 'COLMEX' },
  { key: 'cide', re: /\bcide\b/i, label: 'CIDE' },
  { key: 'chapingo', re: /chapingo|dgip/i, label: 'Chapingo' },
  { key: 'conahcyt', re: /conahcyt|conacyt|snii/i, label: 'CONAHCYT/SNII' },
];

export function extractInstitutionFilter(text: string): string | null {
  const t = normalizeUserText(text).toLowerCase();
  for (const { key, re } of INSTITUTION_PATTERNS) {
    if (re.test(t)) return key;
  }
  if (/los\s+de\s+la\s+(\w+)/i.test(t)) {
    const m = t.match(/los\s+de\s+la\s+(\w+)/i);
    if (m) return m[1].toLowerCase();
  }
  if (/de\s+la\s+unam|de\s+unam|son\s+de\s+unam|sean\s+de\s+la\s+unam/i.test(t)) return 'unam';
  return null;
}

export function institutionLabel(key: string): string {
  return INSTITUTION_PATTERNS.find((p) => p.key === key)?.label ?? key.toUpperCase();
}

export function leadMatchesInstitution(
  org: string,
  sourceName: string,
  key: string,
): boolean {
  const blob = `${org} ${sourceName}`.toLowerCase();
  const known = INSTITUTION_PATTERNS.find((p) => p.key === key);
  if (known) return known.re.test(blob);
  return blob.includes(key);
}

export type LeadRow = {
  id: string;
  org: string;
  source_name: string;
  criteria_fit: string;
  contact_hint?: string;
  problem_signal: string;
  url: string;
  status: string;
};

export function filterOpenLeads(leads: LeadRow[]): LeadRow[] {
  return leads.filter((l) => l.status === 'new' || l.status === 'reviewed');
}
