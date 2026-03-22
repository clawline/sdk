/**
 * @clawlines/sdk - Types
 */

// ── Connection Status ──

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

// ── Message Types ──

export type OutboundPayload = {
  messageId: string;
  chatId: string;
  chatType: string;
  senderId: string;
  senderName: string;
  agentId?: string;
  messageType: string;
  content: string;
  mediaUrl?: string;
  mimeType?: string;
  timestamp: number;
};

export type InboundPacket = {
  type: string;
  data: {
    messageId?: string;
    content?: string;
    chatId?: string;
    agentId?: string;
    senderId?: string;
    isTyping?: boolean;
    agents?: AgentInfo[];
    files?: ContextFile[];
    timestamp?: number;
    [key: string]: unknown;
  };
};

// ── Agent Types ──

export type AgentInfo = {
  id: string;
  name: string;
  isDefault: boolean;
  identityName?: string;
  identityEmoji?: string;
  model?: string;
  description?: string;
  skills?: string[];
  status?: 'online' | 'idle' | 'busy';
};

export type ContextFile = {
  name: string;
  content: string;
  updatedAt?: number;
};

export type AgentContext = {
  files: ContextFile[];
  timestamp: number;
};

// ── Conversation Types ──

export type ConversationSummary = {
  chatId: string;
  agentId?: string;
  senderName?: string;
  lastMessage?: string;
  timestamp?: number;
  unreadCount?: number;
};

// ── Media Types ──

export type MediaOptions = {
  messageType: 'image' | 'voice' | 'audio';
  content: string;
  mediaUrl: string;
  mimeType: string;
  agentId?: string;
};

export type FileOptions = {
  content: string;
  mediaUrl: string;
  mimeType: string;
  fileName?: string;
  agentId?: string;
};

// ── Connection Options ──

export type ClientOptions = {
  /** WebSocket server URL (e.g., wss://gateway.clawlines.net/client) */
  url?: string;
  /** Unique sender ID */
  senderId: string;
  /** Display name for the sender */
  senderName: string;
  /** Authentication token */
  token?: string;
  /** Chat/conversation ID */
  chatId?: string;
  /** Initial agent ID to select */
  agentId?: string;
};

export type PoolOptions = {
  /** Maximum concurrent connections (default: 3) */
  maxConnections?: number;
  /** Idle timeout in milliseconds (default: 5 minutes) */
  idleTimeoutMs?: number;
};

// ── Event Types ──

export type ClawlineEvents = {
  connected: () => void;
  disconnected: () => void;
  connecting: () => void;
  reconnecting: () => void;
  message: (packet: InboundPacket) => void;
  typing: (agentIds: string[]) => void;
  agentList: (agents: AgentInfo[]) => void;
  agentContext: (agentId: string, context: AgentContext) => void;
  error: (error: Error) => void;
};

export type EventKey = keyof ClawlineEvents;
export type EventCallback<K extends EventKey> = ClawlineEvents[K];

// ── Internal Types ──

export type ChannelInstance = {
  connectionId: string;
  ws: WebSocket | null;
  connectionToken: number;
  reconnectAttempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  idleTimer: ReturnType<typeof setTimeout> | null;
  manualClose: boolean;
  currentStatus: ConnectionStatus;
  currentServerUrl: string;
  currentChatId: string;
  currentSenderId: string;
  currentSenderName: string;
  currentAgentId: string;
  currentAuthToken: string;
  lastTouchedAt: number;
};