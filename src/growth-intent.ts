/** Routing determinístico — Peranto Growth → cola Ghost / LinkedIn / pack. */

export type GrowthIntent = 'ghost' | 'linkedin' | 'pack' | 'pending' | 'help';

export function normalizeGrowthText(text: string): string {
  return text
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function wantsFullSocialPack(text: string): boolean {
  const t = normalizeGrowthText(text).toLowerCase();
  return (
    /\bpack\s+(completo|social|de\s+contenido)\b/.test(t) ||
    /\b(todas?\s+las?\s+)?(redes|plataformas|canales)\b/.test(t) ||
    /\bghost\s*\+\s*(linkedin|x|twitter)/.test(t) ||
    /\b(linkedin|x|twitter)\s*\+\s*ghost/.test(t) ||
    /\b(hilo\s+de\s+)?x\s*[,+]+\s*(ig|instagram|linkedin|ghost)/.test(t) ||
    /\bqueue_social_pack\b/.test(t) ||
    /\bpack\s+ghost\b/.test(t) ||
    /\bmulti[- ]?canal\b/.test(t)
  );
}

export function wantsGhostOnly(text: string): boolean {
  const t = normalizeGrowthText(text).toLowerCase();
  if (wantsFullSocialPack(t)) return false;
  if (/linkedin|linked\s*in/.test(t) && !/\bghost\b/.test(t) && !/\blearn\b/.test(t)) {
    return false;
  }
  return (
    /\bghost\b/.test(t) ||
    /\blearn\.peranto\b/.test(t) ||
    /\b(blog|learn)\b/.test(t) ||
    /\b(art[ií]culo|post|borrador|contenido|draft)\b.*\b(ghost|learn|blog)\b/.test(t) ||
    /\b(ghost|learn|blog)\b.*\b(sobre|de|para|acerca)\b/.test(t) ||
    /\b(blog|cms)\s+ghost\b/.test(t) ||
    /\bqueue_ghost_draft\b/.test(t) ||
    /\b(post|art[ií]culo|borrador|contenido)\s+(sobre|de|para|acerca)\b/.test(t) ||
    /\bnecesit[oa].*\b(post|borrador|art[ií]culo|contenido)\b/.test(t)
  );
}

export function wantsGrowthHelp(text: string): boolean {
  const t = normalizeGrowthText(text).toLowerCase();
  if (wantsGhostOnly(t) || wantsFullSocialPack(t)) return false;
  if (/\b(pendiente|cola\s+de\s+aprobaci[oó]n)\b/.test(t)) return false;
  return (
    !t ||
    /^hola\b/.test(t) ||
    /^qu[eé]\s+(comandos?|puedes|haces|acciones?)\b/.test(t) ||
    /^que\s+(comandos?|puedes|haces)\b/.test(t) ||
    /^ayuda\b/.test(t) ||
    /^soy\s+peranto\s+growth/i.test(t) ||
    /mi\s+funci[oó]n\s+principal/i.test(t)
  );
}

export function wantsApprovalPending(text: string): boolean {
  const t = normalizeGrowthText(text).toLowerCase();
  return (
    /\bpendientes?\b/.test(t) &&
    /\b(cola|aprobaci[oó]n|borrador|approval|listo|aprobar)\b/.test(t)
  ) || /\blist_approval_pending\b/.test(t) || /\bqu[eé]\s+hay\s+pendiente\b/.test(t);
}

export function resolveGrowthIntent(text: string): GrowthIntent {
  const t = normalizeGrowthText(text);
  if (!t) return 'help';
  if (wantsGrowthHelp(t)) return 'help';
  if (wantsApprovalPending(t)) return 'pending';
  if (wantsFullSocialPack(t)) return 'pack';
  if (/linkedin|linked\s*in/.test(t.toLowerCase()) && !wantsGhostOnly(t)) return 'linkedin';
  if (wantsGhostOnly(t)) return 'ghost';
  if (
    /\b(post|borrador|art[ií]culo|contenido|escribe|genera|redacta|necesit|draft)\b/i.test(t)
  ) {
    return 'ghost';
  }
  return 'help';
}

export function growthHelpText(): string {
  return [
    '**Peranto Growth** — borradores en cola (aprobación humana antes de publicar).',
    '',
    'Di en lenguaje natural, por ejemplo:',
    '• *Post Ghost sobre Yohualli* → borrador Learn',
    '• *Borrador Ghost sobre la bitácora de fuentes de CriterIA*',
    '• *Post LinkedIn sobre…*',
    '• *Pack completo para todas las redes*',
    '• *¿Qué hay pendiente?*',
    '',
    'Métrica norte: trial CriterIA + primer documento → https://criteria.peranto.app/register',
  ].join('\n');
}
