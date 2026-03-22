/**
 * @clawlines/sdk - ClawlinePool
 * 
 * Multi-connection pool manager extracted from clawChannel.ts
 */

import { ClawlineClient } from './client.js';
import { DEFAULTS, createStableId } from './utils.js';
import type {
  PoolOptions,
  ClientOptions,
  ConnectionStatus,
  InboundPacket,
  AgentInfo,
  AgentContext,
} from './types.js';

type PoolClientOptions = ClientOptions & {
  /** Unique connection ID (auto-generated if not provided) */
  connectionId?: string;
};

type PoolEvents = {
  connectionStatus: (connectionId: string, status: ConnectionStatus) => void;
  message: (connectionId: string, packet: InboundPacket) => void;
  typing: (connectionId: string, agentIds: string[]) => void;
  agentList: (connectionId: string, agents: AgentInfo[]) => void;
  agentContext: (connectionId: string, agentId: string, context: AgentContext) => void;
  error: (connectionId: string, error: Error) => void;
};

type PoolConnection = {
  id: string;
  client: ClawlineClient;
  options: PoolClientOptions;
  lastTouchedAt: number;
};

/**
 * Simple typed event emitter for pool events
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFunction = (...args: any[]) => void;

class PoolEventEmitter<Events extends Record<string, AnyFunction>> {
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
 * ClawlinePool - Multi-connection manager
 * 
 * Manages multiple ClawlineClient connections with automatic pool limiting
 * and idle connection cleanup.
 * 
 * @example
 * ```typescript
 * const pool = new ClawlinePool({ maxConnections: 3 });
 * 
 * pool.on('message', (connectionId, packet) => {
 *   console.log(`[${connectionId}] Message:`, packet);
 * });
 * 
 * const conn1 = pool.connect({
 *   senderId: 'alice',
 *   senderName: 'Alice',
 *   chatId: 'chat-1',
 * });
 * 
 * const conn2 = pool.connect({
 *   senderId: 'bob',
 *   senderName: 'Bob',
 *   chatId: 'chat-2',
 * });
 * 
 * pool.closeAll();
 * ```
 */
export class ClawlinePool extends PoolEventEmitter<PoolEvents> {
  private connections = new Map<string, PoolConnection>();
  private maxConnections: number;
  private idleTimeoutMs: number;

  constructor(options: PoolOptions = {}) {
    super();
    this.maxConnections = options.maxConnections ?? DEFAULTS.MAX_ACTIVE_CONNECTIONS;
    this.idleTimeoutMs = options.idleTimeoutMs ?? DEFAULTS.IDLE_TIMEOUT_MS;
  }

  /**
   * Create a new connection (or reuse existing by connectionId)
   */
  connect(options: PoolClientOptions): string {
    const connectionId = options.connectionId || createStableId('conn');

    // Check for existing connection
    const existing = this.connections.get(connectionId);
    if (existing) {
      existing.client.connect();
      existing.lastTouchedAt = Date.now();
      this.enforcePoolLimit(connectionId);
      return connectionId;
    }

    // Create new client
    const client = new ClawlineClient(options);

    // Wire up events
    client.on('connected', () => {
      this.emit('connectionStatus', connectionId, 'connected');
    });

    client.on('disconnected', () => {
      this.emit('connectionStatus', connectionId, 'disconnected');
    });

    client.on('connecting', () => {
      this.emit('connectionStatus', connectionId, 'connecting');
    });

    client.on('reconnecting', () => {
      this.emit('connectionStatus', connectionId, 'reconnecting');
    });

    client.on('message', (packet) => {
      this.touch(connectionId);
      this.emit('message', connectionId, packet);
    });

    client.on('typing', (agentIds) => {
      this.emit('typing', connectionId, agentIds);
    });

    client.on('agentList', (agents) => {
      this.emit('agentList', connectionId, agents);
    });

    client.on('agentContext', (agentId, context) => {
      this.emit('agentContext', connectionId, agentId, context);
    });

    client.on('error', (error) => {
      this.emit('error', connectionId, error);
    });

    // Store connection
    this.connections.set(connectionId, {
      id: connectionId,
      client,
      options,
      lastTouchedAt: Date.now(),
    });

    // Connect
    client.connect();

    // Enforce pool limit
    this.enforcePoolLimit(connectionId);

    return connectionId;
  }

  /**
   * Close a specific connection
   */
  close(connectionId: string): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;

    conn.client.close();
    this.connections.delete(connectionId);
  }

  /**
   * Close all connections
   */
  closeAll(): void {
    this.connections.forEach((conn) => {
      conn.client.close();
    });
    this.connections.clear();
  }

  /**
   * Get connection status
   */
  getStatus(connectionId: string): ConnectionStatus {
    return this.connections.get(connectionId)?.client.getStatus() ?? 'disconnected';
  }

  /**
   * Get client for a connection (for direct operations)
   */
  getClient(connectionId: string): ClawlineClient | null {
    return this.connections.get(connectionId)?.client ?? null;
  }

  /**
   * Get all active connection IDs
   */
  getActiveConnectionIds(): string[] {
    return [...this.connections.keys()].filter((id) => {
      const conn = this.connections.get(id);
      return conn?.client.isReady();
    });
  }

  /**
   * Get connection count
   */
  getConnectionCount(): number {
    return this.connections.size;
  }

  // ── Convenience methods (delegate to client) ──

  /**
   * Send text message via a connection
   */
  sendText(connectionId: string, content: string, agentId?: string) {
    const client = this.getClient(connectionId);
    if (!client) throw new Error(`Connection ${connectionId} not found`);
    this.touch(connectionId);
    return client.sendText(content, agentId);
  }

  /**
   * Select agent for a connection
   */
  selectAgent(connectionId: string, agentId: string | null): void {
    const client = this.getClient(connectionId);
    if (!client) return;
    client.selectAgent(agentId);
  }

  /**
   * Request agent list for a connection
   */
  requestAgentList(connectionId: string): void {
    const client = this.getClient(connectionId);
    if (!client) return;
    client.requestAgentList();
  }

  /**
   * Get typing agents for a connection
   */
  getTypingAgents(connectionId: string): string[] {
    const client = this.getClient(connectionId);
    return client?.getTypingAgents() ?? [];
  }

  // ── Private Methods ──

  private touch(connectionId: string): void {
    const conn = this.connections.get(connectionId);
    if (conn) {
      conn.lastTouchedAt = Date.now();
    }
  }

  private enforcePoolLimit(excludeConnectionId: string): void {
    const openConnections = [...this.connections.values()].filter(
      (conn) => conn.id !== excludeConnectionId && conn.client.isReady()
    );

    if (openConnections.length < this.maxConnections) return;

    const overflow = openConnections.length - this.maxConnections + 1;

    // Sort by last touched (oldest first)
    const candidates = openConnections.sort((a, b) => a.lastTouchedAt - b.lastTouchedAt);

    // Close oldest connections
    candidates.slice(0, overflow).forEach((conn) => {
      this.close(conn.id);
    });
  }
}