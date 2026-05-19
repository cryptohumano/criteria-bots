import './load-env.ts';
import type {
  Plugin,
  Action,
  ActionResult,
  IAgentRuntime,
  Memory,
  State,
  HandlerCallback,
  HandlerOptions,
  Content,
} from '@elizaos/core';
import { EventType, logger, ModelType } from '@elizaos/core';
import { ensureDmWorldForUser } from './ensure-dm-world.ts';
import { createHmac } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { buildApprovalUiHtml } from './approval-ui.ts';
import {
  ghostTagBySlug,
  ghostTagNamesForPost,
  ghostTagsForPrompt,
  inferGhostTagFromText,
} from './ghost-lab-tags.ts';
import {
  growthHelpText,
  resolveGrowthIntent,
  type GrowthIntent,
} from './growth-intent.ts';

const QUEUE_DIR = join(process.cwd(), '.data');
const QUEUE_FILE = join(QUEUE_DIR, 'approval-queue.json');

export type ApprovalItem = {
  id: string;
  type:
    | 'ghost_draft'
    | 'x_thread'
    | 'ig_carousel'
    | 'tiktok_script'
    | 'youtube_pack'
    | 'linkedin_post';
  status: 'pending' | 'approved' | 'rejected' | 'ghost_failed';
  title: string;
  body: string;
  meta?: Record<string, string>;
  createdAt: string;
};

async function loadQueue(): Promise<ApprovalItem[]> {
  try {
    const raw = await readFile(QUEUE_FILE, 'utf8');
    return JSON.parse(raw) as ApprovalItem[];
  } catch {
    return [];
  }
}

async function saveQueue(items: ApprovalItem[]): Promise<void> {
  await mkdir(QUEUE_DIR, { recursive: true });
  await writeFile(QUEUE_FILE, JSON.stringify(items, null, 2), 'utf8');
}

function newId(): string {
  return `ap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** URL base de la cola (rutas de plugin en ElizaOS). */
export function approvalQueueApiPath(agentId?: string): string {
  const id = agentId ?? process.env.PERANTO_AGENT_ID ?? '';
  if (!id) {
    return '/api/agents/{agentId}/plugins/peranto-growth/approval';
  }
  return `/api/agents/${id}/plugins/peranto-growth/approval`;
}

function asText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(asText).join('\n');
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  return String(value);
}

function formatYoutubeChapters(chapters: unknown): string {
  if (!Array.isArray(chapters)) return asText(chapters);
  return chapters
    .map((c) => {
      if (typeof c === 'string') return c;
      if (c && typeof c === 'object') {
        const o = c as Record<string, unknown>;
        const time = o.time ?? o.timestamp ?? o.start;
        const title = o.title ?? o.text ?? o.name;
        if (time != null && title != null) return `${time} ${title}`;
      }
      return asText(c);
    })
    .join('\n');
}

/** Post LinkedIn personal: experto accesible, academia B2C + legal/enterprise B2B. */
function formatLinkedInPost(drafts: Record<string, unknown>): { body: string; meta: Record<string, string> } {
  const author = process.env.PERANTO_LINKEDIN_AUTHOR?.trim() || 'Marca personal Peranto';
  const headline = process.env.PERANTO_LINKEDIN_HEADLINE?.trim();

  const hook = asText(drafts.linkedin_hook);
  const paragraphs = Array.isArray(drafts.linkedin_paragraphs)
    ? (drafts.linkedin_paragraphs as unknown[]).map(asText).filter(Boolean)
    : drafts.linkedin_body
      ? [asText(drafts.linkedin_body)]
      : [];
  const insights = Array.isArray(drafts.linkedin_insights)
    ? (drafts.linkedin_insights as unknown[]).map((x) => `• ${asText(x)}`)
    : [];
  const audience = asText(drafts.linkedin_audience_angle ?? drafts.linkedin_audience_note);
  const cta = asText(drafts.linkedin_cta);
  const hashtags = Array.isArray(drafts.linkedin_hashtags)
    ? (drafts.linkedin_hashtags as unknown[]).map((h) => (asText(h).startsWith('#') ? asText(h) : `#${asText(h)}`)).join(' ')
    : asText(drafts.linkedin_hashtags);

  const body = [
    '═══ LINKEDIN — publicación personal (copiar/pegar) ═══',
    headline ? `Perfil: ${author} — ${headline}` : `Autor: ${author}`,
    'Tono: experto cercano · B2B (legal/enterprise) + B2C (academia, investigadores)',
    audience ? `Ángulo audiencia: ${audience}` : '',
    '',
    '── HOOK (antes de "ver más") ──',
    hook || '(sin hook)',
    '',
    '── CUERPO ──',
    ...paragraphs,
    insights.length ? ['', '── PUNTOS CLAVE ──', ...insights] : [],
    cta ? ['', '── CTA ──', cta] : [],
    hashtags ? ['', hashtags] : [],
    '',
    '── Checklist al publicar ──',
    '□ Hook en las primeras 2 líneas',
    '□ Párrafos cortos (1 idea por bloque)',
    '□ Sin jerga legal agresiva si la audiencia es academia (B2C)',
    '□ Mencionar aprendizaje o caso real, no solo producto',
    '□ CTA suave (comentario, DM o enlace Learn/CriterIA)',
  ]
    .flat()
    .filter((line) => line !== '')
    .join('\n');

  return {
    body,
    meta: {
      author,
      audience: audience.slice(0, 300),
      format: 'linkedin_personal_expert',
      ...(headline ? { headline } : {}),
    },
  };
}

/** JWT de corta duración para Ghost Admin API (id:secret → token firmado). */
function ghostAdminJwt(apiKey: string): string | null {
  const [id, secretHex] = apiKey.split(':');
  if (!id || !secretHex) return null;

  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT', kid: id })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({ iat: now, exp: now + 5 * 60, aud: '/admin/' }),
  ).toString('base64url');
  const data = `${header}.${payload}`;
  const signature = createHmac('sha256', Buffer.from(secretHex, 'hex'))
    .update(data)
    .digest('base64url');
  return `${data}.${signature}`;
}

async function pushGhostDraft(item: ApprovalItem): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const key = process.env.GHOST_ADMIN_API_KEY?.trim();
  const base = process.env.GHOST_ADMIN_URL?.replace(/\/$/, '');
  if (!key || !base) {
    return { ok: false, error: 'Falta GHOST_ADMIN_URL o GHOST_ADMIN_API_KEY en .env.local' };
  }
  const token = ghostAdminJwt(key);
  if (!token) {
    return {
      ok: false,
      error:
        'GHOST_ADMIN_API_KEY debe ser la Admin API (formato id:secret desde Integrations). No uses GHOST_CONTENT_API_KEY.',
    };
  }

  const r = await fetch(`${base}/ghost/api/admin/posts/?source=html`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Ghost ${token}`,
      'Accept-Version': 'v5.0',
    },
    body: JSON.stringify({
      posts: [
        {
          title: item.title,
          html: item.body,
          custom_excerpt: item.meta?.excerpt,
          status: 'draft',
          tags: ghostTagNamesForPost(
            item.meta?.ghost_tag ?? inferGhostTagFromText(`${item.title} ${item.body}`).slug,
          ),
        },
      ],
    }),
  });

  const data = await r.json();
  if (!r.ok) {
    const msg =
      (data as { errors?: { message?: string }[] })?.errors?.[0]?.message ?? `HTTP ${r.status}`;
    return {
      ok: false,
      error: `Ghost Admin API: ${msg}. Regenera la Admin API Key en learn.peranto.app/ghost → Settings → Integrations.`,
    };
  }
  return { ok: true, data };
}

async function enqueue(item: Omit<ApprovalItem, 'id' | 'status' | 'createdAt'>): Promise<ApprovalItem> {
  const queue = await loadQueue();
  const entry: ApprovalItem = {
    ...item,
    id: newId(),
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  queue.unshift(entry);
  await saveQueue(queue);
  return entry;
}

type ApprovalWebhookEvent = 'pack_enqueued' | 'approved' | 'rejected' | 'ghost_failed';

function approvalApiBase(agentId: string): string {
  const host = (process.env.PERANTO_HOST ?? 'http://localhost:3000').replace(/\/$/, '');
  return `${host}${approvalQueueApiPath(agentId)}`;
}

/** Notifica n8n (fire-and-forget). Payload estable para workflows Slack/email. */
async function notifyApprovalWebhook(
  event: ApprovalWebhookEvent,
  data: {
    agentId?: string;
    topic?: string;
    item?: ApprovalItem;
    items?: ApprovalItem[];
    ghost?: unknown;
    ghost_error?: string;
  },
): Promise<void> {
  const url = process.env.PERANTO_APPROVAL_WEBHOOK?.trim();
  if (!url) return;

  const agentId = data.agentId ?? process.env.PERANTO_AGENT_ID?.trim();
  const apiBase = agentId ? approvalApiBase(agentId) : undefined;
  const q = agentId ? `?agentId=${agentId}` : '';

  const payload: Record<string, unknown> = {
    event,
    timestamp: new Date().toISOString(),
    agent_id: agentId,
    topic: data.topic,
    item: data.item,
    items: data.items,
    ghost: data.ghost,
    ghost_error: data.ghost_error,
    links: apiBase
      ? {
          pending: `${apiBase}/pending${q}`,
          ...(data.item
            ? {
                approve: `${apiBase}/${data.item.id}/approve${q}`,
                reject: `${apiBase}/${data.item.id}/reject${q}`,
                push_ghost:
                  data.item.type === 'ghost_draft'
                    ? `${apiBase}/${data.item.id}/push-ghost${q}`
                    : undefined,
              }
            : {}),
        }
      : undefined,
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'peranto-growth/1.0',
  };
  const secret = process.env.PERANTO_APPROVAL_WEBHOOK_SECRET?.trim();
  if (secret) headers['X-Peranto-Webhook-Secret'] = secret;

  try {
    const r = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) {
      logger.warn({ status: r.status, event }, 'Approval webhook responded with error');
    }
  } catch (e) {
    logger.warn({ e, event }, 'Approval webhook request failed');
  }
}

/** Variables vacías en .env no deben romper el arranque (Zod trata "" como inválido). */
const opt = (schema: z.ZodType<string>) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional());

const configSchema = z.object({
  GHOST_ADMIN_URL: opt(z.string().url()),
  GHOST_ADMIN_API_KEY: opt(z.string().min(1)),
  CRITERIA_REGISTER_URL: opt(z.string().url()),
  PERANTO_APPROVAL_WEBHOOK: opt(z.string().url()),
});

function pluginConfigFromEnv(): Record<string, string | undefined> {
  const pick = (key: string) => {
    const v = process.env[key]?.trim();
    return v ? v : undefined;
  };
  return {
    GHOST_ADMIN_URL: pick('GHOST_ADMIN_URL'),
    GHOST_ADMIN_API_KEY: pick('GHOST_ADMIN_API_KEY'),
    CRITERIA_REGISTER_URL: pick('CRITERIA_REGISTER_URL'),
    PERANTO_APPROVAL_WEBHOOK: pick('PERANTO_APPROVAL_WEBHOOK'),
  };
}

function linkedInOnlyPrompt(topic: string): string {
  const linkedinAuthor = process.env.PERANTO_LINKEDIN_AUTHOR?.trim() || 'fundador Peranto';
  return `Eres el agente de growth de Peranto / CriterIA.
Tema o fuente (puede incluir URL de artículo Ghost): ${topic}
Marca personal: ${linkedinAuthor} — experto accesible, B2C academia cercano, B2B legal solo si aplica.

Genera SOLO post LinkedIn personal en JSON con estas claves exactas:
- linkedin_hook (máx 200 chars, gancho antes de "ver más")
- linkedin_paragraphs (array de 3-5 párrafos, 1ª persona, experto amable)
- linkedin_insights (array de 3-5 bullets prácticos)
- linkedin_audience_angle (1 frase: ángulo B2C academia vs B2B en este tema)
- linkedin_cta (suave, sin pitch agresivo)
- linkedin_hashtags (array de 4-6, sin # en el string)

Si hay URL Ghost, resume la idea del artículo y adapta a LinkedIn (no copies el HTML).
Solo JSON válido, sin markdown.`;
}

function ghostOnlyPrompt(topic: string): string {
  const tag = inferGhostTagFromText(topic);
  return `Eres el agente de growth de Peranto / CriterIA.
Tema o brief del usuario (respétalo literalmente): ${topic}

Tag sugerido por tema: ${tag.slug} (${tag.name})

Tags Ghost del laboratorio:
${ghostTagsForPrompt()}

Genera SOLO un borrador para learn.peranto.app (Ghost CMS) en JSON con estas claves exactas:
- ghost_tag (slug: criteria|lumo|auradid|aura|yohualli|zkpoll|andino|emergency|kume)
- ghost_title
- ghost_excerpt (1-2 frases)
- ghost_html (artículo 600-900 palabras en HTML simple: p, h2, ul; explica el producto/feature con honestidad lab; CTA suave a trial CriterIA al final)

Si el tema es bitácora de fuentes: explica que el LLM consulta web/conocimiento, indexa consultas en BD persistente, y el usuario reutiliza fuentes en el asistente.
Si el tema es Yohualli: prueba de humanidad / attestations (tag yohualli).
Sin LinkedIn, X, IG, TikTok ni YouTube. Solo JSON válido, sin markdown ni XML.`;
}

async function enqueueGhostFromDrafts(
  drafts: Record<string, unknown>,
  topic: string,
): Promise<ApprovalItem | null> {
  if (!drafts.ghost_title) return null;
  const tagSlug = String(drafts.ghost_tag ?? inferGhostTagFromText(topic).slug);
  const lab = ghostTagBySlug(tagSlug) ?? inferGhostTagFromText(topic);
  return enqueue({
    type: 'ghost_draft',
    title: String(drafts.ghost_title),
    body: String(drafts.ghost_html ?? drafts.ghost_excerpt ?? ''),
    meta: {
      excerpt: String(drafts.ghost_excerpt ?? ''),
      ghost_tag: lab.slug,
      ghost_cta: lab.ctaUrl ?? '',
      learn_tag_url: lab.learnTagUrl,
    },
  });
}

async function enqueueLinkedInFromDrafts(
  drafts: Record<string, unknown>,
  topic: string,
): Promise<ApprovalItem | null> {
  if (!drafts.linkedin_hook && !drafts.linkedin_paragraphs && !drafts.linkedin_body) {
    return null;
  }
  const linkedin = formatLinkedInPost(drafts);
  return enqueue({
    type: 'linkedin_post',
    title: `LinkedIn: ${topic.slice(0, 55)}`,
    body: linkedin.body,
    meta: linkedin.meta,
  });
}

const listApprovalPendingAction: Action = {
  name: 'LIST_APPROVAL_PENDING',
  similes: ['PENDING', 'COLA_APROBACION', 'VER_PENDIENTES', 'APPROVAL_QUEUE'],
  description:
    'Lista borradores en cola de aprobación. Para aprobar/rechazar usa el panel "Cola de aprobación" en la barra lateral del agente.',

  validate: async () => false,

  handler: async (
    runtime: IAgentRuntime,
    _message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const pending = (await loadQueue()).filter((i) => i.status === 'pending');
    const lines =
      pending.length === 0
        ? ['No hay borradores pendientes.']
        : pending.map(
            (i) =>
              `• [${i.type}] ${i.id}\n  ${i.title.slice(0, 80)}${i.title.length > 80 ? '…' : ''}`,
          );
    const response: Content = {
      text: `${pending.length} pendiente(s):\n${lines.join('\n')}\n\nAbre la pestaña **Cola de aprobación** en la barra lateral para previsualizar y aprobar.`,
      actions: ['LIST_APPROVAL_PENDING'],
    };
    await callback(response);
    return { text: response.text ?? '', success: true, data: { count: pending.length } };
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: '¿Qué hay pendiente de aprobar?' } },
      {
        name: 'Peranto Growth',
        content: {
          text: 'Te listo la cola. Usa el panel Cola de aprobación en la barra lateral para aprobar.',
          actions: ['LIST_APPROVAL_PENDING'],
        },
      },
    ],
  ],
};

const queueGhostDraftAction: Action = {
  name: 'QUEUE_GHOST_DRAFT',
  similes: [
    'GHOST',
    'GHOST_DRAFT',
    'BORRADOR_GHOST',
    'ARTICULO_GHOST',
    'POST_GHOST',
    'LEARN_PERANTO',
    'CMS_GHOST',
  ],
  description:
    'OBLIGATORIO cuando pidan un artículo/post SOLO para Ghost (learn.peranto.app). Un borrador ghost_draft en cola. NO uses QUEUE_SOCIAL_PACK salvo que pidan explícitamente pack multi-red.',

  validate: async () => false,

  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const topic =
      (message.content.text as string) ||
      'Artículo corto sobre evaluación académica con IA verificable (CriterIA)';

    let drafts: Record<string, unknown> = {};
    try {
      const raw = await runtime.useModel(ModelType.TEXT_LARGE, {
        prompt: ghostOnlyPrompt(topic),
      });
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      drafts = jsonMatch ? (JSON.parse(jsonMatch[0]) as Record<string, unknown>) : { raw };
    } catch (e) {
      logger.warn({ e }, 'Ghost draft LLM parse failed');
      drafts = {
        ghost_tag: inferGhostTagFromText(topic).slug,
        ghost_title: topic.slice(0, 80),
        ghost_excerpt: topic.slice(0, 160),
        ghost_html: `<p>${topic}</p>`,
      };
    }

    const item = await enqueueGhostFromDrafts(drafts, topic);
    if (!item) {
      const response: Content = {
        text: 'No pude generar el borrador Ghost. Intenta de nuevo con el tema o tag del proyecto.',
      };
      await callback(response);
      return { text: response.text ?? '', success: false };
    }

    const agentId = runtime.agentId;
    void notifyApprovalWebhook('pack_enqueued', { agentId, topic, items: [item] });

    const response: Content = {
      text: `Encolado borrador Ghost (draft en learn.peranto.app tras aprobar):\n- [ghost_draft] ${item.id} (pending)\n\nVer: ./scripts/approval.sh show ${item.id}`,
      actions: ['QUEUE_GHOST_DRAFT'],
    };
    await callback(response);
    return { text: response.text ?? '', success: true, data: { itemId: item.id } };
  },

  examples: [
    [
      {
        name: '{{name1}}',
        content: { text: 'Escribe un post para Ghost sobre Andino Wallet y la FEACH' },
      },
      {
        name: 'Peranto Growth',
        content: {
          text: 'Encolé solo el borrador Ghost. Apruébalo en Cola de aprobación antes de publicar.',
          actions: ['QUEUE_GHOST_DRAFT'],
        },
      },
    ],
  ],
};

const queueLinkedInPostAction: Action = {
  name: 'QUEUE_LINKEDIN_POST',
  similes: [
    'LINKEDIN',
    'POST_LINKEDIN',
    'LINKEDIN_POST',
    'BORRADOR_LINKEDIN',
    'LINKEDIN_PERSONAL',
    'PUBLICACION_LINKEDIN',
  ],
  description:
    'Cuando pidan SOLO LinkedIn. Genera un borrador linkedin_post. Si piden Ghost/learn sin LinkedIn, usa QUEUE_GHOST_DRAFT.',

  validate: async () => false,

  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const topic =
      (message.content.text as string) ||
      'Reflexión sobre IA verificable para investigación académica';

    let drafts: Record<string, unknown> = {};
    try {
      const raw = await runtime.useModel(ModelType.TEXT_LARGE, {
        prompt: linkedInOnlyPrompt(topic),
      });
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      drafts = jsonMatch ? (JSON.parse(jsonMatch[0]) as Record<string, unknown>) : { raw };
    } catch (e) {
      logger.warn({ e }, 'LinkedIn draft LLM parse failed');
      drafts = { linkedin_hook: topic.slice(0, 200), linkedin_paragraphs: [topic] };
    }

    const item = await enqueueLinkedInFromDrafts(drafts, topic);
    if (!item) {
      const response: Content = {
        text: 'No pude generar el borrador LinkedIn. Intenta de nuevo con el enlace del artículo Ghost.',
      };
      await callback(response);
      return { text: response.text ?? '', success: false };
    }

    const agentId = runtime.agentId;
    void notifyApprovalWebhook('pack_enqueued', { agentId, topic, items: [item] });

    const response: Content = {
      text: `Encolado borrador LinkedIn para aprobación:\n- [linkedin_post] ${item.id} (pending)\n\nVer: ./scripts/approval.sh show ${item.id}`,
      actions: ['QUEUE_LINKEDIN_POST'],
    };
    await callback(response);
    return { text: response.text ?? '', success: true, data: { itemId: item.id } };
  },

  examples: [
    [
      {
        name: '{{name1}}',
        content: {
          text: 'Haz un post de LinkedIn personal basado en https://learn.peranto.app/mi-articulo',
        },
      },
      {
        name: 'Peranto Growth',
        content: {
          text: 'Listo: borrador LinkedIn en cola. Tono experto B2C academia.',
          actions: ['QUEUE_LINKEDIN_POST'],
        },
      },
    ],
  ],
};

const queueSocialPackAction: Action = {
  name: 'QUEUE_SOCIAL_PACK',
  similes: ['DRAFT_SOCIAL', 'CONTENT_PACK', 'PACK_SOCIAL', 'PACK_CONTENIDO'],
  description:
    'SOLO si piden explícitamente pack completo o varias redes a la vez: Ghost + LinkedIn + X + IG + TikTok + YouTube. Para un solo canal usa QUEUE_GHOST_DRAFT o QUEUE_LINKEDIN_POST.',

  validate: async () => false,

  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    _state: State,
    _options: unknown,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const topic =
      (message.content.text as string) ||
      'Cómo evaluar la calidad académica de un borrador con IA verificable';

    const linkedinAuthor = process.env.PERANTO_LINKEDIN_AUTHOR?.trim() || 'fundador Peranto';
    const linkedinHeadline = process.env.PERANTO_LINKEDIN_HEADLINE?.trim() || 'IA para academia y productos verificables';

    const prompt = `Eres el agente de growth de Peranto / CriterIA.
Tema: ${topic}
ICP producto (B2C academia): investigador individual o equipo universitario pequeño.
Contexto marca personal (${linkedinAuthor}): experto en IA aplicada, product-led growth, B2B legal/enterprise cuando toque y B2C academia siempre cercano y humano — sin tono corporativo frío ni hype.
Objetivo: que registren trial y analicen su primer documento en https://criteria.peranto.app/register

Tags Ghost del laboratorio (elige ghost_tag según el tema; default criteria si es académico):
${ghostTagsForPrompt()}

Genera en JSON con estas claves exactas:
- ghost_tag (slug: criteria|lumo|auradid|aura|yohualli|zkpoll|andino|emergency|kume)
- ghost_title, ghost_excerpt, ghost_html (artículo corto para learn.peranto.app)
- linkedin_hook (máx 200 chars, gancho personal antes de "ver más")
- linkedin_paragraphs (array de 3-5 párrafos cortos, tono experto amable, 1ª persona)
- linkedin_insights (array de 3-5 bullets con aprendizaje práctico)
- linkedin_audience_angle (1 frase: cómo hablar a academia B2C vs legal B2B en este tema)
- linkedin_cta (CTA suave, sin pitch agresivo)
- linkedin_hashtags (array de 4-6 hashtags sin # en el string)
- x_thread (array de 6-8 tweets, máx 280 chars c/u, último con CTA trial)
- ig_slides (array de 5 textos para carrusel)
- tiktok_script (guion 45-60s, hooks en primeros 3s)
- youtube_title, youtube_description, youtube_chapters (array de strings "0:00 Título" o {time,title}), youtube_hook (30s intro)

Solo JSON válido, sin markdown.`;

    let drafts: Record<string, unknown> = {};
    try {
      const raw = await runtime.useModel(ModelType.TEXT_LARGE, { prompt });
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      drafts = jsonMatch ? (JSON.parse(jsonMatch[0]) as Record<string, unknown>) : { raw };
    } catch (e) {
      logger.warn({ e }, 'Social pack LLM parse failed, using fallback');
      drafts = { ghost_title: topic, ghost_excerpt: topic };
    }

    const items: ApprovalItem[] = [];

    const ghostItem = await enqueueGhostFromDrafts(drafts, topic);
    if (ghostItem) items.push(ghostItem);

    if (Array.isArray(drafts.x_thread)) {
      items.push(
        await enqueue({
          type: 'x_thread',
          title: `Hilo X: ${topic.slice(0, 60)}`,
          body: (drafts.x_thread as unknown[]).map(asText).join('\n---\n'),
        }),
      );
    }

    if (Array.isArray(drafts.ig_slides)) {
      items.push(
        await enqueue({
          type: 'ig_carousel',
          title: `IG: ${topic.slice(0, 60)}`,
          body: (drafts.ig_slides as unknown[])
            .map((s, i) => `Slide ${i + 1}: ${asText(s)}`)
            .join('\n'),
        }),
      );
    }

    if (drafts.tiktok_script) {
      items.push(
        await enqueue({
          type: 'tiktok_script',
          title: `TikTok: ${topic.slice(0, 60)}`,
          body: asText(drafts.tiktok_script),
        }),
      );
    }

    if (drafts.youtube_title) {
      items.push(
        await enqueue({
          type: 'youtube_pack',
          title: String(drafts.youtube_title),
          body: [
            String(drafts.youtube_hook ?? ''),
            '',
            String(drafts.youtube_description ?? ''),
            '',
            'Capítulos:',
            formatYoutubeChapters(drafts.youtube_chapters),
          ].join('\n'),
        }),
      );
    }

    const linkedinItem = await enqueueLinkedInFromDrafts(drafts, topic);
    if (linkedinItem) items.push(linkedinItem);

    const agentId = runtime.agentId;
    const apiBase = approvalApiBase(agentId);
    const summary = items.map((i) => `- [${i.type}] ${i.id} (${i.status})`).join('\n');

    if (items.length > 0) {
      void notifyApprovalWebhook('pack_enqueued', { agentId, topic, items });
    }

    const response: Content = {
      text: `Encolados ${items.length} borradores para aprobación humana:\n${summary}\n\nListar: GET ${apiBase}/pending?agentId=${agentId}\nAprobar (p. ej. borrador Ghost): POST ${apiBase}/<id>/approve?agentId=${agentId}\nO en terminal: ./scripts/approval.sh pending`,
      actions: ['QUEUE_SOCIAL_PACK'],
    };
    await callback(response);

    return { text: response.text ?? '', success: true, data: { count: items.length } };
  },

  examples: [
    [
      { name: '{{name1}}', content: { text: 'Prepara contenido sobre citas APA y CriterIA' } },
      {
        name: 'Peranto Growth',
        content: {
          text: 'Encolé borradores para Ghost, LinkedIn, X, IG, TikTok y YouTube. Pendientes de tu OK.',
          actions: ['QUEUE_SOCIAL_PACK'],
        },
      },
    ],
  ],
};

const growthDispatchAction: Action = {
  name: 'GROWTH_DISPATCH',
  similes: [
    'QUEUE_GHOST_DRAFT',
    'GHOST_DRAFT',
    'BORRADOR',
    'CONTENT_DISPATCH',
    'PERANTO_GROWTH',
  ],
  description:
    'Única entrada: encola borrador Ghost, LinkedIn, pack social o lista pendientes según el mensaje.',

  validate: async () => true,

  handler: async (
    runtime: IAgentRuntime,
    message: Memory,
    state: State,
    options: HandlerOptions | undefined,
    callback: HandlerCallback,
  ): Promise<ActionResult> => {
    const userMsg = (message.content.text as string) ?? '';
    const intent = resolveGrowthIntent(userMsg);
    logger.info({ intent, userPreview: userMsg.slice(0, 160) }, 'GROWTH_DISPATCH');

    if (intent === 'help') {
      const response: Content = {
        text: growthHelpText(),
        actions: ['REPLY'],
      };
      await callback(response);
      return { text: response.text ?? '', success: true, data: { intent } };
    }

    const runners: Record<Exclude<GrowthIntent, 'help'>, Action> = {
      ghost: queueGhostDraftAction,
      linkedin: queueLinkedInPostAction,
      pack: queueSocialPackAction,
      pending: listApprovalPendingAction,
    };
    if (message.content && typeof message.content === 'object') {
      message.content.source = 'client_chat';
    }
    const result = await runners[intent].handler(
      runtime,
      message,
      state,
      options as HandlerOptions | undefined,
      callback,
    );
    return result ?? { text: '', success: true, data: { intent } };
  },

  examples: [
    [
      {
        name: '{{name1}}',
        content: { text: 'Post Ghost sobre la bitácora de fuentes de CriterIA' },
      },
      {
        name: 'Peranto Growth',
        content: { text: 'Encolo borrador Ghost.', actions: ['GROWTH_DISPATCH'] },
      },
    ],
  ],
};

const perantoPlugin: Plugin = {
  name: 'peranto-growth',
  description: 'Cola de aprobación, borradores Ghost/social y hooks para n8n',
  events: {
    [EventType.RUN_STARTED]: [
      async ({ runtime, entityId, roomId }) => {
        if (entityId && roomId) {
          await ensureDmWorldForUser(runtime, entityId, roomId);
        }
      },
    ],
  },
  config: (() => {
    const cfg = pluginConfigFromEnv();
    return {
      ...cfg,
      CRITERIA_REGISTER_URL: cfg.CRITERIA_REGISTER_URL ?? 'https://criteria.peranto.app/register',
    };
  })(),
  async init(config) {
    await configSchema.parseAsync(config);
    await mkdir(QUEUE_DIR, { recursive: true });
    logger.info('Peranto growth plugin initialized');
  },
  routes: (() => {
    type RouteRes = {
      status: (n: number) => { json: (v: unknown) => void; send?: (v: unknown) => void };
      json: (v: unknown) => void;
      send?: (v: unknown) => void;
      setHeader?: (name: string, value: string) => void;
    };
    type RouteRuntime = { agentId: string };
    type RouteReq = { params?: { id?: string }; query?: { agentId?: string } };

    const handlePending = async (_req: unknown, res: { json: (v: unknown) => void }) => {
      const pending = (await loadQueue()).filter((i) => i.status === 'pending');
      res.json({ pending, count: pending.length });
    };

    const handleShow = async (
      req: { params?: { id?: string } },
      res: RouteRes,
    ) => {
      const id = req.params?.id as string;
      const item = (await loadQueue()).find((i) => i.id === id);
      if (!item) {
        res.status(404).json({ error: 'not_found' });
        return;
      }
      res.json({ item });
    };

    const handleApprove = async (
      req: { params?: { id?: string } },
      res: RouteRes,
      runtime?: RouteRuntime,
    ) => {
      const id = req.params?.id as string;
      const queue = await loadQueue();
      const item = queue.find((i) => i.id === id);
      if (!item) {
        res.status(404).json({ error: 'not_found' });
        return;
      }

      const agentId = runtime?.agentId;

      if (item.type === 'ghost_draft') {
        const ghost = await pushGhostDraft(item);
        if (!ghost.ok) {
          item.status = 'ghost_failed';
          await saveQueue(queue);
          void notifyApprovalWebhook('ghost_failed', { agentId, item, ghost_error: ghost.error });
          res.status(502).json({
            item,
            success: false,
            ghost_error: ghost.error,
            hint: 'Crea una Custom Integration en Ghost y copia la Admin API Key (id:secret), no la Content API.',
          });
          return;
        }
        item.status = 'approved';
        await saveQueue(queue);
        void notifyApprovalWebhook('approved', { agentId, item, ghost: ghost.data });
        res.json({ item, success: true, ghost: ghost.data });
        return;
      }

      item.status = 'approved';
      await saveQueue(queue);
      void notifyApprovalWebhook('approved', { agentId, item });
      res.json({ item, success: true, note: 'Aprobado. Publicación manual en X/IG/TikTok/YT (sin API de pago).' });
    };

    const handlePushGhost = async (
      req: { params?: { id?: string } },
      res: RouteRes,
      runtime?: RouteRuntime,
    ) => {
      const id = req.params?.id as string;
      const queue = await loadQueue();
      const item = queue.find((i) => i.id === id);
      if (!item || item.type !== 'ghost_draft') {
        res.status(404).json({ error: 'not_found_or_not_ghost_draft' });
        return;
      }
      const agentId = runtime?.agentId;
      const ghost = await pushGhostDraft(item);
      if (!ghost.ok) {
        item.status = 'ghost_failed';
        await saveQueue(queue);
        void notifyApprovalWebhook('ghost_failed', { agentId, item, ghost_error: ghost.error });
        res.status(502).json({ item, success: false, ghost_error: ghost.error });
        return;
      }
      item.status = 'approved';
      await saveQueue(queue);
      void notifyApprovalWebhook('approved', { agentId, item, ghost: ghost.data });
      res.json({ item, success: true, ghost: ghost.data });
    };

    const handleReject = async (
      req: { params?: { id?: string } },
      res: RouteRes,
      runtime?: RouteRuntime,
    ) => {
      const id = req.params?.id as string;
      const queue = await loadQueue();
      const item = queue.find((i) => i.id === id);
      if (!item) {
        res.status(404).json({ error: 'not_found' });
        return;
      }
      item.status = 'rejected';
      await saveQueue(queue);
      void notifyApprovalWebhook('rejected', { agentId: runtime?.agentId, item });
      res.json({ item });
    };

    const handleApprovalUi = async (
      _req: RouteReq,
      res: RouteRes,
      runtime?: RouteRuntime,
    ) => {
      const agentId = runtime?.agentId ?? '';
      const apiBase = `/api/agents/${agentId}/plugins/peranto-growth/approval`;
      const html = buildApprovalUiHtml({ agentId, apiBase });
      res.setHeader?.('Content-Type', 'text/html; charset=utf-8');
      if (res.send) res.send(html);
      else res.json(html);
    };

    const handleApprovalRoot = async (
      req: RouteReq,
      res: RouteRes,
      runtime?: RouteRuntime,
    ) => {
      const agentId = (req.query?.agentId as string) || runtime?.agentId || '';
      const q = agentId ? `?agentId=${encodeURIComponent(agentId)}` : '';
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=ui${q}"><script>location.replace('ui${q}')</script></head><body><p><a href="ui${q}">Abrir cola de aprobación</a></p></body></html>`;
      res.setHeader?.('Content-Type', 'text/html; charset=utf-8');
      if (res.send) res.send(html);
      else res.json({ redirect: `ui${q}`, pending: `pending${q}` });
    };

    const paths = ['/approval/pending', '/api/approval/pending'];
    const showPaths = ['/approval/:id', '/api/approval/:id'];
    const uiPaths = ['/approval/ui', '/api/approval/ui'];
    const approvePaths = ['/approval/:id/approve', '/api/approval/:id/approve'];
    const pushGhostPaths = ['/approval/:id/push-ghost', '/api/approval/:id/push-ghost'];
    const rejectPaths = ['/approval/:id/reject', '/api/approval/:id/reject'];

    const rootPaths = ['/approval', '/api/approval', '/approval/', '/api/approval/'];

    return [
      {
        name: 'Cola de aprobación',
        path: uiPaths[0],
        public: true,
        type: 'GET' as const,
        handler: handleApprovalUi,
      },
      {
        name: 'approval-ui-api-alias',
        path: uiPaths[1],
        public: false,
        type: 'GET' as const,
        handler: handleApprovalUi,
      },
      ...rootPaths.map((path, i) => ({
        name: `approval-root${i || ''}`,
        path,
        public: false,
        type: 'GET' as const,
        handler: handleApprovalRoot,
      })),
      ...paths.map((path, i) => ({
        name: `approval-pending${i || ''}`,
        path,
        public: false,
        type: 'GET' as const,
        handler: handlePending,
      })),
      ...showPaths.map((path, i) => ({
        name: `approval-show${i || ''}`,
        path,
        public: false,
        type: 'GET' as const,
        handler: handleShow,
      })),
      ...approvePaths.map((path, i) => ({
        name: `approval-approve${i || ''}`,
        path,
        public: false,
        type: 'POST' as const,
        handler: handleApprove,
      })),
      ...pushGhostPaths.map((path, i) => ({
        name: `approval-push-ghost${i || ''}`,
        path,
        public: false,
        type: 'POST' as const,
        handler: handlePushGhost,
      })),
      ...rejectPaths.map((path, i) => ({
        name: `approval-reject${i || ''}`,
        path,
        public: false,
        type: 'POST' as const,
        handler: handleReject,
      })),
    ];
  })(),
  actions: [
    growthDispatchAction,
    listApprovalPendingAction,
    queueGhostDraftAction,
    queueLinkedInPostAction,
    queueSocialPackAction,
  ],
};

export default perantoPlugin;
