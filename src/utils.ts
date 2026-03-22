/**
 * @clawlines/sdk - Utility Functions
 */

const DEFAULT_WS_URL = 'wss://gateway.clawlines.net/client';

/**
 * Create a stable unique ID with prefix, timestamp, and random suffix
 */
export function createStableId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Build WebSocket URL with query parameters
 */
export function buildSocketUrl(
  serverUrl: string,
  chatId?: string,
  agentId?: string,
  token?: string
): string {
  const base = serverUrl || DEFAULT_WS_URL;
  const parsed = new URL(base);
  if (chatId) parsed.searchParams.set('chatId', chatId);
  if (agentId) parsed.searchParams.set('agentId', agentId);
  if (token) parsed.searchParams.set('token', token);
  return parsed.toString();
}

/**
 * Derive HTTP base URL from WebSocket URL
 * - wss:// -> https://
 * - ws:// -> http://
 * - Remove /client or /backend suffix
 */
export function deriveHttpBaseUrl(wsUrl: string): string {
  return wsUrl
    .replace(/^wss:/, 'https:')
    .replace(/^ws:/, 'http:')
    .replace(/\/client\/?$/, '')
    .replace(/\/backend\/?$/, '');
}

/**
 * Get the WebSocket constructor for the current environment
 */
export function getWebSocketClass(): typeof WebSocket {
  // Browser environment
  if (typeof globalThis.WebSocket !== 'undefined') {
    return globalThis.WebSocket;
  }
  
  // Node.js environment - user must provide 'ws' package
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ws = require('ws');
    return ws.WebSocket || ws;
  } catch {
    throw new Error(
      'WebSocket not available. In Node.js, install "ws" package: npm install ws'
    );
  }
}

/**
 * Constants
 */
export const DEFAULTS = {
  WS_URL: DEFAULT_WS_URL,
  MAX_RECONNECT_ATTEMPTS: 6,
  MAX_ACTIVE_CONNECTIONS: 3,
  IDLE_TIMEOUT_MS: 5 * 60 * 1000, // 5 minutes
  TYPING_TIMEOUT_MS: 5000, // 5 seconds
} as const;