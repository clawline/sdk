/**
 * @clawlines/sdk
 * 
 * Clawlines client SDK for WebSocket communication with agent gateways.
 * 
 * @example Basic usage
 * ```typescript
 * import { ClawlineClient } from '@clawlines/sdk';
 * 
 * const client = new ClawlineClient({
 *   url: 'wss://gateway.clawlines.net/client',
 *   senderId: 'alice',
 *   senderName: 'Alice',
 *   token: 'user-token-001',
 *   chatId: 'my-chat',
 *   agentId: 'main',
 * });
 * 
 * client.on('connected', () => console.log('Connected!'));
 * client.on('message', (packet) => console.log('Message:', packet));
 * client.on('typing', (agentIds) => console.log('Typing:', agentIds));
 * client.on('agentList', (agents) => console.log('Agents:', agents));
 * 
 * client.connect();
 * client.sendText('Hello');
 * client.close();
 * ```
 * 
 * @example Multi-connection pool
 * ```typescript
 * import { ClawlinePool } from '@clawlines/sdk';
 * 
 * const pool = new ClawlinePool({ maxConnections: 3 });
 * 
 * pool.on('message', (connectionId, packet) => {
 *   console.log(`[${connectionId}]`, packet);
 * });
 * 
 * const conn1 = pool.connect({ senderId: 'alice', senderName: 'Alice', chatId: 'chat-1' });
 * const conn2 = pool.connect({ senderId: 'bob', senderName: 'Bob', chatId: 'chat-2' });
 * 
 * pool.sendText(conn1, 'Hello from Alice');
 * pool.closeAll();
 * ```
 */

// Main exports
export { ClawlineClient } from './client.js';
export { ClawlinePool } from './pool.js';

// Utilities
export {
  createStableId,
  buildSocketUrl,
  deriveHttpBaseUrl,
  getWebSocketClass,
  DEFAULTS,
} from './utils.js';

// Protocol helpers
export {
  createTextMessageFrame,
  createRawPacketFrame,
  createAgentListRequest,
  createAgentSelectRequest,
  createAgentContextRequest,
  createConversationListRequest,
  createHistoryRequest,
  createAddReactionRequest,
  createRemoveReactionRequest,
  createTypingRequest,
  createEditMessageRequest,
  createDeleteMessageRequest,
  parseInboundPacket,
  extractAgentList,
  extractAgentContext,
  extractTypingInfo,
  extractChatIdFromConnectionOpen,
} from './protocol.js';

// Types
export type {
  ConnectionStatus,
  OutboundPayload,
  InboundPacket,
  AgentInfo,
  ContextFile,
  AgentContext,
  ConversationSummary,
  MediaOptions,
  FileOptions,
  ClientOptions,
  PoolOptions,
  ClawlineEvents,
  EventKey,
  EventCallback,
} from './types.js';