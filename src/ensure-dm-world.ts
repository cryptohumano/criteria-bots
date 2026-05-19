import {
  ChannelType,
  createUniqueUuid,
  logger,
  Role,
  type IAgentRuntime,
  type UUID,
} from '@elizaos/core';

function isDmRoom(room: {
  type?: string;
  metadata?: Record<string, unknown>;
}): boolean {
  return (
    room.type === ChannelType.DM ||
    room.type === 'DM' ||
    room.metadata?.isDm === true ||
    room.metadata?.channelType === 'DM'
  );
}

/**
 * Bootstrap ENTITY_JOINED solo corre en el primer agente del proyecto.
 * Cada agente necesita world con ownership para DMs (settings provider + chat).
 */
export async function ensureDmWorldForUser(
  runtime: IAgentRuntime,
  entityId: UUID,
  roomId: UUID,
): Promise<void> {
  const room = await runtime.getRoom(roomId);
  if (!room || !isDmRoom(room)) return;

  const messageServerId = room.messageServerId;
  if (!messageServerId) return;

  const worldId = createUniqueUuid(runtime, messageServerId);
  const worldMetadata = {
    ownership: { ownerId: entityId },
    roles: { [entityId]: Role.OWNER },
    settings: {} as Record<string, unknown>,
  };

  try {
    const existing = await runtime.getWorld(worldId);
    if (existing?.metadata?.ownership?.ownerId === entityId) return;

    await runtime.ensureConnection({
      entityId,
      roomId,
      worldId,
      messageServerId,
      channelId: room.channelId ?? roomId,
      type: ChannelType.DM,
      source: 'peranto-dm-setup',
      metadata: worldMetadata,
    });

    if (existing && !existing.metadata?.ownership) {
      await runtime.updateWorld({
        ...existing,
        metadata: { ...existing.metadata, ...worldMetadata },
      });
    }
  } catch (error) {
    logger.warn(
      {
        agentId: runtime.agentId,
        entityId,
        roomId,
        error: error instanceof Error ? error.message : String(error),
      },
      'ensureDmWorldForUser failed',
    );
  }
}
