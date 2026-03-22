/**
 * @clawlines/sdk - Protocol (Message Frame Construction)
 * 
 * All message types and frame formats extracted from clawChannel.ts
 */

import { createStableId } from './utils.js';
import type { OutboundPayload, InboundPacket, AgentInfo, ContextFile, AgentContext } from './types.js';

// ── Outbound Message Frames ──

/**
 * Create a text message frame
 */
export function createTextMessageFrame(
  payload: OutboundPayload
): { type: string; data: OutboundPayload } {
  return { type: 'message.receive', data: payload };
}

/**
 * Create a raw packet frame
 */
export function createRawPacketFrame(
  type: string,
  data: Record<string, unknown>
): { type: string; data: Record<string, unknown> } {
  return { type, data };
}

/**
 * Create agent.list.get request
 */
export function createAgentListRequest(): { type: string; data: { requestId: string } } {
  return {
    type: 'agent.list.get',
    data: { requestId: createStableId('agent-list') },
  };
}

/**
 * Create agent.select request
 */
export function createAgentSelectRequest(
  agentId: string | null
): { type: string; data: { requestId: string; agentId: string | null } } {
  return {
    type: 'agent.select',
    data: {
      requestId: createStableId('agent-select'),
      agentId,
    },
  };
}

/**
 * Create agent.context.get request
 */
export function createAgentContextRequest(
  agentId: string
): { type: string; data: { requestId: string; agentId: string } } {
  return {
    type: 'agent.context.get',
    data: {
      requestId: createStableId('agent-context'),
      agentId,
    },
  };
}

/**
 * Create conversation.list.get request
 */
export function createConversationListRequest(
  agentId?: string
): { type: string; data: { requestId: string; agentId?: string } } {
  return {
    type: 'conversation.list.get',
    data: {
      requestId: createStableId('conv-list'),
      agentId,
    },
  };
}

/**
 * Create history.get request
 */
export function createHistoryRequest(
  chatId: string
): { type: string; data: { requestId: string; chatId: string } } {
  return {
    type: 'history.get',
    data: {
      requestId: createStableId('history'),
      chatId,
    },
  };
}

/**
 * Create reaction.add request
 */
export function createAddReactionRequest(
  messageId: string,
  chatId: string,
  senderId: string,
  emoji: string
): { type: string; data: Record<string, unknown> } {
  return {
    type: 'reaction.add',
    data: {
      messageId,
      chatId,
      senderId,
      emoji,
      timestamp: Date.now(),
    },
  };
}

/**
 * Create reaction.remove request
 */
export function createRemoveReactionRequest(
  messageId: string,
  chatId: string,
  senderId: string,
  emoji: string
): { type: string; data: Record<string, unknown> } {
  return {
    type: 'reaction.remove',
    data: {
      messageId,
      chatId,
      senderId,
      emoji,
      timestamp: Date.now(),
    },
  };
}

/**
 * Create typing request
 */
export function createTypingRequest(
  chatId: string,
  senderId: string,
  isTyping: boolean
): { type: string; data: Record<string, unknown> } {
  return {
    type: 'typing',
    data: {
      chatId,
      senderId,
      isTyping,
      timestamp: Date.now(),
    },
  };
}

/**
 * Create message.edit request
 */
export function createEditMessageRequest(
  messageId: string,
  chatId: string,
  senderId: string,
  newContent: string
): { type: string; data: Record<string, unknown> } {
  return {
    type: 'message.edit',
    data: {
      messageId,
      chatId,
      senderId,
      content: newContent,
      timestamp: Date.now(),
    },
  };
}

/**
 * Create message.delete request
 */
export function createDeleteMessageRequest(
  messageId: string,
  chatId: string,
  senderId: string
): { type: string; data: Record<string, unknown> } {
  return {
    type: 'message.delete',
    data: {
      messageId,
      chatId,
      senderId,
      timestamp: Date.now(),
    },
  };
}

// ── Inbound Packet Parsing ──

/**
 * Parse inbound packet from raw string
 */
export function parseInboundPacket(raw: string): InboundPacket | null {
  try {
    return JSON.parse(raw) as InboundPacket;
  } catch {
    return null;
  }
}

/**
 * Extract agents from agent.list packet
 */
export function extractAgentList(packet: InboundPacket): AgentInfo[] {
  if (packet.type !== 'agent.list') return [];
  const agents = packet.data?.agents;
  return Array.isArray(agents) ? (agents as AgentInfo[]) : [];
}

/**
 * Extract agent context from agent.context packet
 */
export function extractAgentContext(packet: InboundPacket): { agentId: string; context: AgentContext } | null {
  if (packet.type !== 'agent.context') return null;
  
  const agentId = typeof packet.data?.agentId === 'string' ? packet.data.agentId : '';
  if (!agentId) return null;
  
  const rawFiles = packet.data?.files;
  const files = Array.isArray(rawFiles)
    ? rawFiles.filter(
        (file): file is ContextFile =>
          !!file &&
          typeof file.name === 'string' &&
          typeof file.content === 'string' &&
          (file.updatedAt === undefined || typeof file.updatedAt === 'number')
      )
    : [];
  
  const timestamp = typeof packet.data?.timestamp === 'number' ? packet.data.timestamp : Date.now();
  
  return {
    agentId,
    context: { files, timestamp },
  };
}

/**
 * Extract typing info from typing packet
 */
export function extractTypingInfo(packet: InboundPacket): {
  agentId: string;
  senderId: string;
  isTyping: boolean;
} | null {
  if (packet.type !== 'typing') return null;
  
  return {
    agentId: typeof packet.data?.agentId === 'string' ? packet.data.agentId : '',
    senderId: typeof packet.data?.senderId === 'string' ? packet.data.senderId : '',
    isTyping: packet.data?.isTyping === true,
  };
}

/**
 * Check if packet is connection.open
 */
export function isConnectionOpenPacket(packet: InboundPacket): boolean {
  return packet.type === 'connection.open';
}

/**
 * Extract chatId from connection.open packet
 */
export function extractChatIdFromConnectionOpen(packet: InboundPacket): string | null {
  if (!isConnectionOpenPacket(packet)) return null;
  return typeof packet.data?.chatId === 'string' ? packet.data.chatId : null;
}