/**
 * @clawlines/sdk - ClawlineClient
 * 
 * Core client class extracted from clawChannel.ts ChannelManager
 */

import {
  DEFAULTS,
  createStableId,
  buildSocketUrl,
  deriveHttpBaseUrl,
  getWebSocketClass,
} from './utils.js';
import {
  createTextMessageFrame,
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
import type {
  ClientOptions,
  ConnectionStatus,
  ClawlineEvents,
  EventKey,
  EventCallback,
  OutboundPayload,
  InboundPacket,
  AgentInfo,
  AgentContext,
  MediaOptions,
  FileOptions,
} from './types.js';

/**
 * Simple typed event emitter (no Node.js dependencies)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFunction = (...args: any[]) => void;

class TypedEventEmitter<Events extends Record<string, AnyFunction>> {
  private listeners = new Map<keyof Events, Set<AnyFunction>>();

  on<K extends keyof Events>(event: K, callback: Events[K]): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    return () => this.off(event, callback);
  }

  off<K extends keyof Events>(event: K, callback: Events[K]): void {
    this.listeners.get(event)?.delete(callback);
  }

  emit<K extends keyof Events>(event: K, ...args: Parameters<Events[K]>): void {
    this.listeners.get(event)?.forEach((cb) => cb(...args));
  }

  removeAllListeners(): void {
    this.listeners.clear();
  }
}

/**
 * ClawlineClient - Single connection WebSocket client
 * 
 * @example
 * ```typescript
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
 * client.connect();
 * client.sendText('Hello');
 * client.close();
 * ```
 */
export class ClawlineClient extends TypedEventEmitter<ClawlineEvents> {
  private ws: WebSocket | null = null;
  private connectionToken = 0;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private manualClose = false;
  
  private currentStatus: ConnectionStatus = 'disconnected';
  private currentServerUrl: string;
  private currentChatId: string;
  private currentSenderId: string;
  private currentSenderName: string;
  private currentAgentId: string;
  private currentAuthToken: string;
  
  private typingAgents = new Set<string>();
  private typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private agentContexts = new Map<string, AgentContext>();

  constructor(private options: ClientOptions) {
    super();
    this.currentServerUrl = options.url || DEFAULTS.WS_URL;
    this.currentChatId = options.chatId || '';
    this.currentSenderId = options.senderId;
    this.currentSenderName = options.senderName;
    this.currentAgentId = options.agentId || '';
    this.currentAuthToken = options.token || '';
  }

  // ── Connection Management ──

  /**
   * Connect to the WebSocket server
   */
  connect(): void {
    // Extract chatId from URL if not set
    let chatId = this.currentChatId;
    if (!chatId) {
      try {
        const urlParams = new URL(this.currentServerUrl).searchParams;
        chatId = urlParams.get('chatId') || urlParams.get('channelId') || '';
      } catch {
        // ignore invalid URL; WebSocket constructor will throw separately
      }
    }

    // Check if already connected with same params
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN) &&
      this.currentChatId === chatId &&
      this.currentServerUrl === this.options.url &&
      this.currentAgentId === (this.options.agentId || '')
    ) {
      this.touch();
      return;
    }

    // Close existing connection
    this.closeInstance(false);

    // Update state
    this.currentChatId = chatId;
    this.currentAgentId = this.options.agentId || '';
    this.currentAuthToken = this.options.token || '';
    this.manualClose = false;

    const token = ++this.connectionToken;
    this.updateStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    // Create WebSocket
    const WebSocketClass = getWebSocketClass();
    const socket = new WebSocketClass(
      buildSocketUrl(this.currentServerUrl, this.options.chatId, this.options.agentId, this.options.token)
    );
    this.ws = socket;
    this.touch();

    // Event handlers
    socket.addEventListener('open', () => {
      if (this.connectionToken !== token || this.ws !== socket) return;
      this.reconnectAttempts = 0;
      this.updateStatus('connected');
      this.touch();
      // Request agent list on connect
      try {
        this.requestAgentList();
      } catch {
        // ignore
      }
    });

    socket.addEventListener('message', (event: MessageEvent) => {
      if (this.connectionToken !== token || this.ws !== socket) return;
      this.touch();

      try {
        const raw = typeof event.data === 'string' ? event.data : String(event.data);
        const packet = parseInboundPacket(raw);
        if (!packet) return;

        // Handle connection.open - update chatId
        const newChatId = extractChatIdFromConnectionOpen(packet);
        if (newChatId) {
          this.currentChatId = newChatId;
        }

        // Handle agent.list
        const agents = extractAgentList(packet);
        if (agents.length > 0) {
          this.emit('agentList', agents);
        }

        // Handle agent.context
        const contextInfo = extractAgentContext(packet);
        if (contextInfo) {
          this.agentContexts.set(contextInfo.agentId, contextInfo.context);
          this.emit('agentContext', contextInfo.agentId, contextInfo.context);
        }

        // Handle typing
        const typingInfo = extractTypingInfo(packet);
        if (typingInfo) {
          // Ignore our own typing echo
          if (typingInfo.senderId && typingInfo.senderId === this.currentSenderId) {
            return;
          }
          const agentId = typingInfo.agentId || this.currentAgentId;
          this.setTypingState(agentId, typingInfo.isTyping);
        }

        // Emit all messages
        this.emit('message', packet);
      } catch {
        // ignore malformed packets
      }
    });

    socket.addEventListener('close', () => {
      if (this.connectionToken !== token) return;
      this.ws = null;
      this.clearIdleTimer();
      if (this.manualClose) {
        this.updateStatus('disconnected');
        return;
      }
      this.scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      // close event handles recovery
      this.emit('error', new Error('WebSocket error'));
    });
  }

  /**
   * Close the connection
   */
  close(): void {
    this.closeInstance(true);
  }

  /**
   * Get current connection status
   */
  getStatus(): ConnectionStatus {
    return this.currentStatus;
  }

  /**
   * Get current chat ID
   */
  getChatId(): string {
    return this.currentChatId;
  }

  /**
   * Check if connection is ready
   */
  isReady(): boolean {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  // ── Message Sending ──

  /**
   * Send a text message
   */
  sendText(content: string, agentId?: string): OutboundPayload {
    this.ensureConnected();

    const payload: OutboundPayload = {
      messageId: createStableId('msg'),
      chatId: this.currentChatId,
      chatType: 'direct',
      senderId: this.currentSenderId,
      senderName: this.currentSenderName,
      messageType: 'text',
      content,
      timestamp: Date.now(),
    };

    const resolvedAgentId = agentId || this.currentAgentId;
    if (resolvedAgentId) {
      payload.agentId = resolvedAgentId;
    }

    this.touch();
    this.ws!.send(JSON.stringify(createTextMessageFrame(payload)));
    return payload;
  }

  /**
   * Send a text message with parent (reply)
   */
  sendTextWithParent(content: string, parentId: string, agentId?: string): OutboundPayload {
    this.ensureConnected();

    const payload: OutboundPayload & { parentId?: string } = {
      messageId: createStableId('msg'),
      chatId: this.currentChatId,
      chatType: 'direct',
      senderId: this.currentSenderId,
      senderName: this.currentSenderName,
      messageType: 'text',
      content,
      timestamp: Date.now(),
      parentId,
    };

    const resolvedAgentId = agentId || this.currentAgentId;
    if (resolvedAgentId) {
      payload.agentId = resolvedAgentId;
    }

    this.touch();
    this.ws!.send(JSON.stringify(createTextMessageFrame(payload)));
    return payload;
  }

  /**
   * Send a media message (image/voice/audio)
   */
  sendMedia(opts: MediaOptions): OutboundPayload {
    this.ensureConnected();

    const payload: OutboundPayload = {
      messageId: createStableId('msg'),
      chatId: this.currentChatId,
      chatType: 'direct',
      senderId: this.currentSenderId,
      senderName: this.currentSenderName,
      messageType: opts.messageType,
      content: opts.content,
      mediaUrl: opts.mediaUrl,
      mimeType: opts.mimeType,
      timestamp: Date.now(),
    };

    const resolvedAgentId = opts.agentId || this.currentAgentId;
    if (resolvedAgentId) {
      payload.agentId = resolvedAgentId;
    }

    this.touch();
    this.ws!.send(JSON.stringify(createTextMessageFrame(payload)));
    return payload;
  }

  /**
   * Send a file message
   */
  sendFile(opts: FileOptions): OutboundPayload {
    this.ensureConnected();

    const payload: OutboundPayload = {
      messageId: createStableId('msg'),
      chatId: this.currentChatId,
      chatType: 'direct',
      senderId: this.currentSenderId,
      senderName: this.currentSenderName,
      messageType: 'file',
      content: opts.content || opts.fileName || 'File',
      mediaUrl: opts.mediaUrl,
      mimeType: opts.mimeType,
      timestamp: Date.now(),
    };

    const resolvedAgentId = opts.agentId || this.currentAgentId;
    if (resolvedAgentId) {
      payload.agentId = resolvedAgentId;
    }

    this.touch();
    this.ws!.send(JSON.stringify(createTextMessageFrame(payload)));
    return payload;
  }

  /**
   * Send a raw packet
   */
  sendRaw(packet: { type: string; data: Record<string, unknown> }): void {
    this.ensureConnected();
    this.touch();
    this.ws!.send(JSON.stringify(packet));
  }

  // ── Agent Management ──

  /**
   * Request the list of available agents
   */
  requestAgentList(): void {
    this.sendRaw(createAgentListRequest());
  }

  /**
   * Select an agent
   */
  selectAgent(agentId: string | null): void {
    this.currentAgentId = agentId || '';
    this.sendRaw(createAgentSelectRequest(agentId));
  }

  /**
   * Request agent context (files, etc.)
   */
  requestAgentContext(agentId: string): void {
    this.sendRaw(createAgentContextRequest(agentId));
  }

  /**
   * Get cached agent context
   */
  getAgentContext(agentId: string): AgentContext | null {
    return this.agentContexts.get(agentId) ?? null;
  }

  // ── Conversation Management ──

  /**
   * Request conversation history
   */
  requestHistory(chatId: string): void {
    this.sendRaw(createHistoryRequest(chatId));
  }

  /**
   * Request conversation list
   */
  requestConversationList(agentId?: string): void {
    this.sendRaw(createConversationListRequest(agentId || this.currentAgentId || undefined));
  }

  // ── Reactions ──

  /**
   * Add a reaction to a message
   */
  addReaction(messageId: string, emoji: string): void {
    if (!this.currentChatId) return;
    this.sendRaw(createAddReactionRequest(messageId, this.currentChatId, this.currentSenderId, emoji));
  }

  /**
   * Remove a reaction from a message
   */
  removeReaction(messageId: string, emoji: string): void {
    if (!this.currentChatId) return;
    this.sendRaw(createRemoveReactionRequest(messageId, this.currentChatId, this.currentSenderId, emoji));
  }

  // ── Message Edit/Delete ──

  /**
   * Edit a message
   */
  editMessage(messageId: string, newContent: string): void {
    if (!this.currentChatId) return;
    this.sendRaw(createEditMessageRequest(messageId, this.currentChatId, this.currentSenderId, newContent));
  }

  /**
   * Delete a message
   */
  deleteMessage(messageId: string): void {
    if (!this.currentChatId) return;
    this.sendRaw(createDeleteMessageRequest(messageId, this.currentChatId, this.currentSenderId));
  }

  // ── Typing Status ──

  /**
   * Send typing indicator
   */
  sendTyping(isTyping = true): void {
    if (!this.currentChatId) return;
    this.sendRaw(createTypingRequest(this.currentChatId, this.currentSenderId, isTyping));
  }

  /**
   * Get current typing agents
   */
  getTypingAgents(): string[] {
    return [...this.typingAgents];
  }

  // ── File Upload (HTTP) ──

  /**
   * Upload a file via HTTP multipart
   * Returns the uploaded file URL
   */
  async uploadFile(file: File | Blob, fileName?: string): Promise<string> {
    const httpBase = deriveHttpBaseUrl(this.currentServerUrl);

    const formData = new FormData();
    if (file instanceof File) {
      formData.append('file', file);
    } else {
      formData.append('file', file, fileName || 'file');
    }

    const headers: Record<string, string> = {};
    if (this.currentAuthToken) {
      // JWT tokens are long (> 32 chars), short tokens are relay admin tokens
      if (this.currentAuthToken.length > 32) {
        headers['Authorization'] = `Bearer ${this.currentAuthToken}`;
      } else {
        headers['x-relay-admin-token'] = this.currentAuthToken;
      }
    }

    const res = await fetch(`${httpBase}/api/media/upload`, {
      method: 'POST',
      body: formData,
      headers,
    });

    if (!res.ok) {
      throw new Error(`Upload failed: ${res.status}`);
    }

    const data = await res.json() as { url?: string };
    return data.url ?? '';
  }

  // ── Private Methods ──

  private updateStatus(status: ConnectionStatus): void {
    this.currentStatus = status;
    switch (status) {
      case 'connected':
        this.emit('connected');
        break;
      case 'disconnected':
        this.emit('disconnected');
        break;
      case 'connecting':
        this.emit('connecting');
        break;
      case 'reconnecting':
        this.emit('reconnecting');
        break;
    }
  }

  private touch(): void {
    this.scheduleIdleClose();
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private scheduleIdleClose(): void {
    this.clearIdleTimer();
    if (!this.ws || this.currentStatus === 'disconnected') return;

    this.idleTimer = setTimeout(() => {
      this.closeInstance(true);
    }, DEFAULTS.IDLE_TIMEOUT_MS);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= DEFAULTS.MAX_RECONNECT_ATTEMPTS) {
      this.updateStatus('disconnected');
      return;
    }

    this.reconnectAttempts += 1;
    const delay = Math.min(1000 * 2 ** (this.reconnectAttempts - 1), 15000);
    this.updateStatus('reconnecting');
    this.clearReconnectTimer();

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualClose) {
        this.connect();
      }
    }, delay);
  }

  private closeInstance(manual: boolean): void {
    this.manualClose = manual;
    this.clearReconnectTimer();
    this.clearIdleTimer();
    this.clearAllTyping();
    this.connectionToken += 1;

    const socket = this.ws;
    this.ws = null;

    if (socket) {
      try {
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close(1000, manual ? 'Manual close' : 'Connection replaced');
        }
      } catch {
        // ignore
      }
    }

    if (manual) {
      this.updateStatus('disconnected');
    }
  }

  private ensureConnected(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Socket is not connected.');
    }
  }

  // ── Typing State Management ──

  private setTypingState(agentId: string, isTyping: boolean): void {
    if (!agentId) return;

    if (isTyping) {
      this.typingAgents.add(agentId);
      this.clearTypingTimer(agentId);
      const timerKey = agentId;
      this.typingTimers.set(
        timerKey,
        setTimeout(() => {
          this.setTypingState(agentId, false);
        }, DEFAULTS.TYPING_TIMEOUT_MS)
      );
    } else {
      this.typingAgents.delete(agentId);
      this.clearTypingTimer(agentId);
    }

    this.emit('typing', [...this.typingAgents]);
  }

  private clearTypingTimer(agentId: string): void {
    const timer = this.typingTimers.get(agentId);
    if (timer) {
      clearTimeout(timer);
      this.typingTimers.delete(agentId);
    }
  }

  private clearAllTyping(): void {
    this.typingTimers.forEach((timer) => clearTimeout(timer));
    this.typingTimers.clear();
    this.typingAgents.clear();
  }
}