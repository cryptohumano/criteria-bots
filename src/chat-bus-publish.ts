import type { Content, HandlerCallback, IAgentRuntime, Memory } from '@elizaos/core';
import { getLocalServerUrl, logger } from '@elizaos/core';
import { v4 as uuidv4 } from 'uuid';

/** Respuesta visible en el hilo del chat (agent_response), no solo en memorias / panel de acción. */
export function chatReply(text: string, thought?: string): Content {
  return {
    text,
    actions: ['REPLY'],
    simple: true,
    ...(thought ? { thought } : {}),
  };
}

/** Publica en el bus de mensajes del servidor Eliza (misma ruta que la UI). */
export async function publishAllianceChatReply(
  runtime: IAgentRuntime,
  message: Memory,
  text: string,
): Promise<void> {
  const body = text?.trim();
  if (!body) return;

  try {
    const room = await runtime.getRoom(message.roomId);
    const world = message.worldId ? await runtime.getWorld(message.worldId) : null;
    const channelId = room?.channelId;
    const messageServerId = world?.messageServerId;
    if (!channelId || !messageServerId) {
      logger.warn(
        { roomId: message.roomId, worldId: message.worldId },
        'publishAllianceChatReply: sin channelId/messageServerId',
      );
      return;
    }

    const meta = message.metadata as { sourceId?: string } | undefined;
    const inReplyTo = meta?.sourceId;

    const payload = {
      messageId: uuidv4(),
      channel_id: channelId,
      message_server_id: messageServerId,
      author_id: runtime.agentId,
      content: body,
      in_reply_to_message_id: inReplyTo,
      source_type: 'agent_response',
      raw_message: { text: body, actions: ['REPLY'] },
      metadata: {
        agent_id: runtime.agentId,
        agentName: runtime.character.name,
        isDm: true,
      },
    };

    const res = await fetch(getLocalServerUrl('/api/messaging/submit'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      logger.warn(
        { status: res.status, channelId },
        'publishAllianceChatReply: submit falló (¿servidor caído?)',
      );
    }
  } catch (e) {
    logger.warn({ e }, 'publishAllianceChatReply error');
  }
}

export function wrapChatCallback(
  _runtime: IAgentRuntime,
  _message: Memory,
  callback: HandlerCallback,
): HandlerCallback {
  return async (content) => {
    const text = typeof content.text === 'string' ? content.text : '';
    const reply = text.trim() ? chatReply(text, content.thought) : content;
    return callback(reply);
  };
}

/** Publicación extra al bus si el chat no muestra respuestas (PERANTO_CHAT_PUBLISH=true). */
export async function maybePublishChatReply(
  runtime: IAgentRuntime,
  message: Memory,
  text: string,
): Promise<void> {
  if (process.env.PERANTO_CHAT_PUBLISH === 'true') {
    await publishAllianceChatReply(runtime, message, text);
  }
}
