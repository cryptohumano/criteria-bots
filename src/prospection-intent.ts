/** Routing determinístico — lenguaje natural → acción concreta. */

import { extractInstitutionFilter, normalizeUserText } from './lead-filters.ts';

export type ProspectionIntent =
  | 'briefing'
  | 'sources'
  | 'leads'
  | 'product_fit'
  | 'scan'
  | 'scan_p1_people'
  | 'add_source'
  | 'draft';

/** Decisores / contactos públicos en fuentes P1 (OSINT). */
export function wantsP1Stakeholders(t: string): boolean {
  const s = normalizeUserText(t);
  if (
    /personas?\s+(de\s+)?(importancia|contacto|clave)|contactos?\s+p1|decisores?\s+p1|osint\s+personas?|buscar\s+personas?|escanear\s+personas?/i.test(
      s,
    )
  ) {
    return true;
  }
  return (
    /personas?|contactos?|decisor|responsables?|coordinador|director(a)?|stakeholder|gente\s+clave/i.test(
      s,
    ) && /\bp1\b|prioridad\s+alta|personas?\s+del\s+p1/i.test(s)
  );
}

/** Análisis leads [high] × CriterIA. */
export function wantsHighCriteriaAnalysis(t: string): boolean {
  const s = normalizeUserText(t).toLowerCase();
  return (
    (/\bhigh\b|encaje\s+alto|prioridad\s+alta/i.test(s) &&
      /analiz|encaja|criteri|dedican|a\s+qué\s+se|funciona|producto|negocio/i.test(s)) ||
    /analizar\s+(los\s+)?high|los\s+high.*criteri/i.test(s)
  );
}

/** Top picks / a quién contactar primero. */
export function wantsRecommendations(t: string): boolean {
  const s = normalizeUserText(t).toLowerCase();
  return /recomiendas?|cu[aá]les?\s+(ir|contactar|priorizar|seguir)|a\s+qui[eé]n\s+ir|mejor(es)?\s+opci[oó]n|prioridad\s+de\s+contacto/i.test(
    s,
  );
}

/** CriterIA + encaje + alianzas vs ventas (no menú briefing). */
export function wantsCriteriaBusinessQuestion(t: string): boolean {
  const s = normalizeUserText(t).toLowerCase();
  if (wantsHighCriteriaAnalysis(s)) return true;
  return (
    /criteri?a/i.test(s) &&
    (/listos?\s+para|encajan?|encaje|proyecto|alianzas?|ventas?|cómo\s+encaja|para\s+qué|inteligencia/i.test(
      s,
    ) ||
      /leads?.*criteri|criteri.*leads?/i.test(s))
  );
}

/** Correos / contactos prioritarios. */
export function wantsLeadContacts(t: string): boolean {
  const s = normalizeUserText(t).toLowerCase();
  if (wantsCriteriaBusinessQuestion(s)) return false;
  return (
    /correos?|emails?|e-?mail/i.test(s) &&
    (/leads?|important|revisar|priorit|listos|alta|high|criteri|contacto/i.test(s) ||
      /qué\s+correos/i.test(s))
  );
}

/** Encaje por producto/lab (sin mencionar CriterIA). */
export function wantsProductQuestion(t: string): boolean {
  const s = normalizeUserText(t).toLowerCase();
  return /para\s+qué\s+producto|qué\s+producto|producto\s+nos\s+funciona|encajan?\s+con\s+(el\s+)?(lab|producto)/i.test(
    s,
  );
}

/** Listar / filtrar cola (incl. "los de la UNAM"). */
export function wantsLeads(t: string): boolean {
  const s = normalizeUserText(t).toLowerCase();
  if (wantsCriteriaBusinessQuestion(s) || wantsLeadContacts(s) || wantsProductQuestion(s)) return false;
  if (extractInstitutionFilter(s)) return true;
  return /leads?|aliados?\s+(en|de)\s*cola|cuántos\s+leads|qué\s+leads|que\s+leads|los\s+que\s+sean|muéstrame|muestrame|filtra/i.test(
    s,
  );
}

/** Solo dashboard explícito — no cada "qué…" con otras palabras. */
export function wantsBriefing(t: string): boolean {
  const s = normalizeUserText(t).toLowerCase();
  if (
    wantsRecommendations(s) ||
    wantsCriteriaBusinessQuestion(s) ||
    wantsLeadContacts(s) ||
    wantsLeads(s) ||
    wantsP1Stakeholders(s) ||
    extractInstitutionFilter(s) ||
    /borrador|criteri|encaja|correos?|leads?/i.test(s)
  ) {
    return false;
  }
  const stripped = s.replace(/^(ok|vale|bueno)[,!\s]*/i, '').trim();
  if (!stripped || /^hola([,!\s]|$)/i.test(stripped)) return true;
  if (/^hola[,!\s]+qué\s+tenemos/i.test(stripped)) return true;
  return (
    /^qué\s+tenemos\s*\??$/i.test(stripped) ||
    /^que\s+tenemos\s*\??$/i.test(stripped) ||
    /^(estado|resumen|panorama|dashboard)\s*\??$/i.test(stripped) ||
    /por\s+dónde\s+empiezo|arranque|cola\s+vac[ií]a$/i.test(s)
  );
}

export function wantsProductFit(t: string): boolean {
  return (
    wantsRecommendations(t) ||
    wantsCriteriaBusinessQuestion(t) ||
    wantsHighCriteriaAnalysis(t) ||
    wantsProductQuestion(t)
  );
}

export function resolveProspectionIntent(text: string): ProspectionIntent {
  const t = normalizeUserText(text).toLowerCase();
  if (!t) return 'briefing';

  if (/https?:\/\//.test(t) && /añade|agrega|add|registra|nueva\s+fuente/.test(t)) {
    return 'add_source';
  }
  if (
    /borrador|outreach|primer\s+contacto|draft_alliance|dame\s+un\s+borrador/.test(t) ||
    /lead_[a-z0-9_]+/i.test(t)
  ) {
    return 'draft';
  }
  if (wantsProductFit(t)) {
    return 'product_fit';
  }
  if (wantsBriefing(t)) {
    return 'briefing';
  }
  if (wantsP1Stakeholders(t)) {
    return 'scan_p1_people';
  }
  if (wantsLeadContacts(t) || wantsLeads(t)) {
    return 'leads';
  }
  if (
    /escane|scan|barrer|run_mx|alliance_scan|generar\s+leads|prospección\s+activa|buscar\s+aliados/.test(
      t,
    ) &&
    !/personas?|contactos?|decisor/i.test(t)
  ) {
    return 'scan';
  }
  if (
    /fuentes?|catálogo|catalogo|priorizar|evaluar\s+fuentes|starter\s+pack|\bp2\b|\bp3\b/.test(t) ||
    /¿?qué\s+fuentes|listado\s+de\s+fuentes/i.test(t) ||
    (/\bp1\b/.test(t) && /prioridad|fuentes?|catálogo/i.test(t) && !/correos?|emails?/i.test(t))
  ) {
    return 'sources';
  }
  if (/criteri|leads?|encaja|alianzas?|correos?/i.test(t)) {
    return 'product_fit';
  }
  return 'briefing';
}

export function intentToActionName(intent: ProspectionIntent): string {
  switch (intent) {
    case 'briefing':
      return 'ALLIANCE_BI_BRIEFING';
    case 'sources':
      return 'LIST_ALLIANCE_SOURCES';
    case 'leads':
      return 'LIST_ALLIANCE_LEADS';
    case 'product_fit':
      return 'ALLIANCE_PRODUCT_FIT';
    case 'scan':
      return 'RUN_MX_ALLIANCE_SCAN';
    case 'scan_p1_people':
      return 'SCAN_P1_STAKEHOLDERS';
    case 'add_source':
      return 'ADD_ALLIANCE_SOURCE';
    case 'draft':
      return 'DRAFT_ALLIANCE_OUTREACH';
    default:
      return 'ALLIANCE_BI_BRIEFING';
  }
}

export function normalizeDispatchActionName(name: string): string {
  const n = name.toUpperCase().replace(/[^A-Z_]/g, '');
  if (n.includes('PROSPECTION') || n.includes('PROPTION') || n.includes('DISPATCH')) {
    return 'PROSPECTION_DISPATCH';
  }
  return name;
}
