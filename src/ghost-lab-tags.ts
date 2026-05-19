/**
 * Tags Ghost del laboratorio Peranto — alineadas con landing-peranto
 * src/config/research-projects.ts (ghostTag por proyecto).
 * Fuente: https://learn.peranto.app/tag/{slug}/
 */

export type LabTagGroup = 'solidarity' | 'identity' | 'governance' | 'commons' | 'health';

export type GhostLabTag = {
  slug: string;
  projectId: string;
  group: LabTagGroup;
  /** Nombre legible en Ghost */
  name: string;
  /** Audiencia y tono para growth */
  audience: 'b2c_academia' | 'b2b_legal' | 'b2c_community' | 'b2b_infra' | 'research';
  /** Cuándo priorizar promoción (CriterIA sigue siendo métrica norte salvo petición explícita) */
  promoteWhen: string;
  ctaUrl?: string;
  learnTagUrl: string;
};

const LEARN = 'https://learn.peranto.app';

export const GHOST_LAB_TAGS: GhostLabTag[] = [
  {
    slug: 'criteria',
    projectId: 'criteria',
    group: 'identity',
    name: 'CriterIA',
    audience: 'b2c_academia',
    promoteWhen:
      'Redacción académica, tesis, APA, evaluación de borradores, asistente LLM con rigor. Métrica norte del agente.',
    ctaUrl: 'https://criteria.peranto.app/register',
    learnTagUrl: `${LEARN}/tag/criteria/`,
  },
  {
    slug: 'lumo',
    projectId: 'lumo',
    group: 'solidarity',
    name: 'Lumo',
    audience: 'b2c_community',
    promoteWhen:
      'Movilidad comunitaria, colectivos, taxis, PoC Polkadot — sin hype tipo Uber; pilotos locales.',
    ctaUrl: 'https://github.com/cryptohumano/lumo',
    learnTagUrl: `${LEARN}/tag/lumo/`,
  },
  {
    slug: 'auradid',
    projectId: 'auradid',
    group: 'identity',
    name: 'AuraDID',
    audience: 'b2b_infra',
    promoteWhen: 'DID, credenciales verificables, legado KILT, Substrate/Polkadot — tono técnico-soberano.',
    ctaUrl: 'https://github.com/cryptohumano/auradid',
    learnTagUrl: `${LEARN}/tag/auradid/`,
  },
  {
    slug: 'aura',
    projectId: 'aura',
    group: 'identity',
    name: 'Aura Wallet',
    audience: 'b2b_infra',
    promoteWhen: 'Wallet soberana PWA, Polkadot/Kusama/PVM — base de Andino y Emergency.',
    ctaUrl: 'https://github.com/cryptohumano/aura-pwa',
    learnTagUrl: `${LEARN}/tag/aura/`,
  },
  {
    slug: 'yohualli',
    projectId: 'yohualli',
    group: 'governance',
    name: 'Yohualli Protocol',
    audience: 'research',
    promoteWhen:
      'Prueba de humanidad sin biometría invasiva, anti-Sybil, ZK, democracia digital — busca mecenazgo/aliados.',
    ctaUrl: 'https://yohualli.up.railway.app/attestations',
    learnTagUrl: `${LEARN}/tag/yohualli/`,
  },
  {
    slug: 'zkpoll',
    projectId: 'zkpoll',
    group: 'governance',
    name: 'zkPoll',
    audience: 'research',
    promoteWhen: 'Votación con privacidad (ZK) — gobernanza y participación.',
    ctaUrl: 'https://github.com/cryptohumano/zkPoll-System',
    learnTagUrl: `${LEARN}/tag/zkpoll/`,
  },
  {
    slug: 'andino',
    projectId: 'andino',
    group: 'commons',
    name: 'Andino Wallet',
    audience: 'b2c_community',
    promoteWhen: 'Andinismo, bitácora GPS firmada, FEACH, evidencia de cumbres — comunidad outdoor Chile.',
    ctaUrl: 'https://github.com/cryptohumano/andino-wallet-pwa',
    learnTagUrl: `${LEARN}/tag/andino/`,
  },
  {
    slug: 'emergency',
    projectId: 'emergency',
    group: 'commons',
    name: 'Emergency Wallet',
    audience: 'b2c_community',
    promoteWhen: 'Rescate, alertas on-chain, radio blockchain — resiliencia sin backend central.',
    ctaUrl: 'https://github.com/cryptohumano/emergency-wallet-pwa',
    learnTagUrl: `${LEARN}/tag/emergency/`,
  },
  {
    slug: 'kume',
    projectId: 'kume',
    group: 'health',
    name: 'Kume',
    audience: 'b2c_community',
    promoteWhen: 'Salud / bienestar en PWA — experimento del laboratorio.',
    ctaUrl: 'https://github.com/cryptohumano/kume-pwa',
    learnTagUrl: `${LEARN}/tag/kume/`,
  },
];

/** Tags editoriales además de las del laboratorio */
export const GHOST_EDITORIAL_TAGS = ['growth-agent', 'learn'] as const;

export function ghostTagBySlug(slug: string): GhostLabTag | undefined {
  return GHOST_LAB_TAGS.find((t) => t.slug === slug);
}

export function inferGhostTagFromText(text: string): GhostLabTag {
  const lower = text.toLowerCase();
  for (const tag of GHOST_LAB_TAGS) {
    if (
      lower.includes(tag.slug) ||
      lower.includes(tag.name.toLowerCase()) ||
      lower.includes(tag.projectId)
    ) {
      return tag;
    }
  }
  if (/criteri|tesis|apa|borrador académ|investigador/i.test(text)) {
    return ghostTagBySlug('criteria')!;
  }
  return ghostTagBySlug('criteria')!;
}

export function ghostTagsForPrompt(): string {
  return GHOST_LAB_TAGS.map(
    (t) =>
      `- ${t.slug} (${t.name}, ${t.group}): ${t.promoteWhen} CTA: ${t.ctaUrl ?? LEARN}`,
  ).join('\n');
}

export function ghostTagNamesForPost(primarySlug: string): { name: string }[] {
  const names = new Set<string>([primarySlug, 'growth-agent', 'learn']);
  return [...names].map((name) => ({ name }));
}
