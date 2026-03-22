# @clawlines/sdk

[English](#english) | [中文](#中文)

---

<a name="english"></a>

## English

Clawlines client SDK for WebSocket communication with agent gateways.

### Installation

```bash
npm install @clawlines/sdk

# Node.js users also need:
npm install ws
```

### Quick Start

```typescript
import { ClawlineClient } from '@clawlines/sdk';

const client = new ClawlineClient({
  url: 'wss://gateway.clawlines.net/client',
  senderId: 'alice',
  senderName: 'Alice',
  token: 'user-token-001',
  chatId: 'my-chat',
  agentId: 'main',
});

// Event handlers
client.on('connected', () => console.log('Connected!'));
client.on('disconnected', () => console.log('Disconnected'));
client.on('message', (packet) => console.log('Message:', packet));
client.on('typing', (agentIds) => console.log('Typing:', agentIds));
client.on('agentList', (agents) => console.log('Agents:', agents));
client.on('agentContext', (agentId, context) => console.log('Context:', agentId, context));
client.on('error', (error) => console.error('Error:', error));

// Connect
client.connect();

// Send messages
client.sendText('Hello, world!');
client.sendTextWithParent('Reply', 'parent-message-id');
client.sendMedia({
  messageType: 'image',
  content: 'Image',
  mediaUrl: 'https://example.com/image.jpg',
  mimeType: 'image/jpeg',
});
client.sendFile({
  content: 'Document',
  mediaUrl: 'https://example.com/doc.pdf',
  mimeType: 'application/pdf',
  fileName: 'document.pdf',
});

// Agent management
client.requestAgentList();
client.selectAgent('research');
client.requestAgentContext('research');
const context = client.getAgentContext('research');

// Conversation management
client.requestHistory('chat-id');
client.requestConversationList('agent-id');

// Reactions
client.addReaction('message-id', '👍');
client.removeReaction('message-id', '👍');

// Message editing
client.editMessage('message-id', 'Updated content');
client.deleteMessage('message-id');

// Typing indicator
client.sendTyping(true);

// File upload (HTTP multipart)
const file = new File(['content'], 'test.txt', { type: 'text/plain' });
const url = await client.uploadFile(file);
console.log('Uploaded:', url);

// Close
client.close();
```

### Multi-Connection Pool

```typescript
import { ClawlinePool } from '@clawlines/sdk';

const pool = new ClawlinePool({ maxConnections: 3 });

pool.on('connectionStatus', (connectionId, status) => {
  console.log(`[${connectionId}] Status: ${status}`);
});
pool.on('message', (connectionId, packet) => {
  console.log(`[${connectionId}] Message:`, packet);
});

const conn1 = pool.connect({
  senderId: 'alice',
  senderName: 'Alice',
  chatId: 'chat-1',
});
const conn2 = pool.connect({
  senderId: 'bob',
  senderName: 'Bob',
  chatId: 'chat-2',
});

pool.sendText(conn1, 'Hello from Alice');
pool.closeAll();
```

### API Reference

#### `ClawlineClient`

##### Constructor

```typescript
new ClawlineClient(options: ClientOptions)
```

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `url` | `string` | No | WebSocket server URL (default: `wss://gateway.clawlines.net/client`) |
| `senderId` | `string` | Yes | Unique sender ID |
| `senderName` | `string` | Yes | Display name |
| `token` | `string` | No | Authentication token |
| `chatId` | `string` | No | Chat/conversation ID |
| `agentId` | `string` | No | Initial agent ID |

##### Events

| Event | Callback | Description |
|-------|----------|-------------|
| `connected` | `() => void` | Connection established |
| `disconnected` | `() => void` | Connection closed |
| `connecting` | `() => void` | Connecting in progress |
| `reconnecting` | `() => void` | Reconnecting after disconnect |
| `message` | `(packet: InboundPacket) => void` | Message received |
| `typing` | `(agentIds: string[]) => void` | Typing state changed |
| `agentList` | `(agents: AgentInfo[]) => void` | Agent list received |
| `agentContext` | `(agentId: string, context: AgentContext) => void` | Agent context received |
| `error` | `(error: Error) => void` | Error occurred |

##### Methods

| Method | Description |
|--------|-------------|
| `connect()` | Connect to server |
| `close()` | Close connection |
| `getStatus()` | Get connection status |
| `getChatId()` | Get current chat ID |
| `isReady()` | Check if connection is ready |
| `sendText(content, agentId?)` | Send text message |
| `sendTextWithParent(content, parentId, agentId?)` | Send reply message |
| `sendMedia(options)` | Send media message |
| `sendFile(options)` | Send file message |
| `sendRaw(packet)` | Send raw packet |
| `requestAgentList()` | Request agent list |
| `selectAgent(agentId)` | Select agent |
| `requestAgentContext(agentId)` | Request agent context |
| `getAgentContext(agentId)` | Get cached agent context |
| `requestHistory(chatId)` | Request chat history |
| `requestConversationList(agentId?)` | Request conversation list |
| `addReaction(messageId, emoji)` | Add reaction |
| `removeReaction(messageId, emoji)` | Remove reaction |
| `editMessage(messageId, newContent)` | Edit message |
| `deleteMessage(messageId)` | Delete message |
| `sendTyping(isTyping?)` | Send typing indicator |
| `getTypingAgents()` | Get typing agents |
| `uploadFile(file, fileName?)` | Upload file via HTTP |

#### `ClawlinePool`

##### Constructor

```typescript
new ClawlinePool(options?: PoolOptions)
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `maxConnections` | `number` | `3` | Maximum concurrent connections |
| `idleTimeoutMs` | `number` | `300000` | Idle timeout (5 minutes) |

##### Methods

| Method | Description |
|--------|-------------|
| `connect(options)` | Create new connection, returns connection ID |
| `close(connectionId)` | Close specific connection |
| `closeAll()` | Close all connections |
| `getStatus(connectionId)` | Get connection status |
| `getClient(connectionId)` | Get ClawlineClient instance |
| `getActiveConnectionIds()` | Get active connection IDs |
| `getConnectionCount()` | Get total connection count |
| `sendText(connectionId, content, agentId?)` | Send text via connection |
| `selectAgent(connectionId, agentId)` | Select agent for connection |
| `requestAgentList(connectionId)` | Request agent list |
| `getTypingAgents(connectionId)` | Get typing agents |

### Constants

```typescript
import { DEFAULTS } from '@clawlines/sdk';

DEFAULTS.WS_URL              // 'wss://gateway.clawlines.net/client'
DEFAULTS.MAX_RECONNECT_ATTEMPTS  // 6
DEFAULTS.MAX_ACTIVE_CONNECTIONS  // 3
DEFAULTS.IDLE_TIMEOUT_MS     // 300000 (5 minutes)
DEFAULTS.TYPING_TIMEOUT_MS   // 5000 (5 seconds)
```

---

<a name="中文"></a>

## 中文

Clawlines 客户端 SDK，用于与 Agent Gateway 建立 WebSocket 通信。

### 安装

```bash
npm install @clawlines/sdk

# Node.js 用户还需要：
npm install ws
```

### 快速开始

```typescript
import { ClawlineClient } from '@clawlines/sdk';

const client = new ClawlineClient({
  url: 'wss://gateway.clawlines.net/client',
  senderId: 'alice',
  senderName: 'Alice',
  token: 'user-token-001',
  chatId: 'my-chat',
  agentId: 'main',
});

// 事件处理
client.on('connected', () => console.log('已连接！'));
client.on('disconnected', () => console.log('已断开'));
client.on('message', (packet) => console.log('消息:', packet));
client.on('typing', (agentIds) => console.log('正在输入:', agentIds));
client.on('agentList', (agents) => console.log('Agent 列表:', agents));
client.on('agentContext', (agentId, context) => console.log('上下文:', agentId, context));
client.on('error', (error) => console.error('错误:', error));

// 连接
client.connect();

// 发送消息
client.sendText('你好，世界！');
client.sendTextWithParent('回复', '父消息ID');
client.sendMedia({
  messageType: 'image',
  content: '图片',
  mediaUrl: 'https://example.com/image.jpg',
  mimeType: 'image/jpeg',
});
client.sendFile({
  content: '文档',
  mediaUrl: 'https://example.com/doc.pdf',
  mimeType: 'application/pdf',
  fileName: 'document.pdf',
});

// Agent 管理
client.requestAgentList();
client.selectAgent('research');
client.requestAgentContext('research');
const context = client.getAgentContext('research');

// 会话管理
client.requestHistory('chat-id');
client.requestConversationList('agent-id');

// 反应
client.addReaction('message-id', '👍');
client.removeReaction('message-id', '👍');

// 消息编辑
client.editMessage('message-id', '更新后的内容');
client.deleteMessage('message-id');

// 输入状态
client.sendTyping(true);

// 文件上传 (HTTP multipart)
const file = new File(['content'], 'test.txt', { type: 'text/plain' });
const url = await client.uploadFile(file);
console.log('已上传:', url);

// 关闭
client.close();
```

### 多连接池

```typescript
import { ClawlinePool } from '@clawlines/sdk';

const pool = new ClawlinePool({ maxConnections: 3 });

pool.on('connectionStatus', (connectionId, status) => {
  console.log(`[${connectionId}] 状态: ${status}`);
});
pool.on('message', (connectionId, packet) => {
  console.log(`[${connectionId}] 消息:`, packet);
});

const conn1 = pool.connect({
  senderId: 'alice',
  senderName: 'Alice',
  chatId: 'chat-1',
});
const conn2 = pool.connect({
  senderId: 'bob',
  senderName: 'Bob',
  chatId: 'chat-2',
});

pool.sendText(conn1, 'Alice 的问候');
pool.closeAll();
```

### API 参考

#### `ClawlineClient`

##### 构造函数

```typescript
new ClawlineClient(options: ClientOptions)
```

| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| `url` | `string` | 否 | WebSocket 服务器 URL（默认：`wss://gateway.clawlines.net/client`） |
| `senderId` | `string` | 是 | 唯一发送者 ID |
| `senderName` | `string` | 是 | 显示名称 |
| `token` | `string` | 否 | 认证令牌 |
| `chatId` | `string` | 否 | 会话 ID |
| `agentId` | `string` | 否 | 初始 Agent ID |

##### 事件

| 事件 | 回调 | 说明 |
|------|------|------|
| `connected` | `() => void` | 连接已建立 |
| `disconnected` | `() => void` | 连接已关闭 |
| `connecting` | `() => void` | 正在连接 |
| `reconnecting` | `() => void` | 断开后重连中 |
| `message` | `(packet: InboundPacket) => void` | 收到消息 |
| `typing` | `(agentIds: string[]) => void` | 输入状态变化 |
| `agentList` | `(agents: AgentInfo[]) => void` | 收到 Agent 列表 |
| `agentContext` | `(agentId: string, context: AgentContext) => void` | 收到 Agent 上下文 |
| `error` | `(error: Error) => void` | 发生错误 |

##### 方法

| 方法 | 说明 |
|------|------|
| `connect()` | 连接到服务器 |
| `close()` | 关闭连接 |
| `getStatus()` | 获取连接状态 |
| `getChatId()` | 获取当前会话 ID |
| `isReady()` | 检查连接是否就绪 |
| `sendText(content, agentId?)` | 发送文本消息 |
| `sendTextWithParent(content, parentId, agentId?)` | 发送回复消息 |
| `sendMedia(options)` | 发送媒体消息 |
| `sendFile(options)` | 发送文件消息 |
| `sendRaw(packet)` | 发送原始数据包 |
| `requestAgentList()` | 请求 Agent 列表 |
| `selectAgent(agentId)` | 选择 Agent |
| `requestAgentContext(agentId)` | 请求 Agent 上下文 |
| `getAgentContext(agentId)` | 获取缓存的 Agent 上下文 |
| `requestHistory(chatId)` | 请求会话历史 |
| `requestConversationList(agentId?)` | 请求会话列表 |
| `addReaction(messageId, emoji)` | 添加反应 |
| `removeReaction(messageId, emoji)` | 移除反应 |
| `editMessage(messageId, newContent)` | 编辑消息 |
| `deleteMessage(messageId)` | 删除消息 |
| `sendTyping(isTyping?)` | 发送输入状态 |
| `getTypingAgents()` | 获取正在输入的 Agent |
| `uploadFile(file, fileName?)` | 通过 HTTP 上传文件 |

#### `ClawlinePool`

##### 构造函数

```typescript
new ClawlinePool(options?: PoolOptions)
```

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `maxConnections` | `number` | `3` | 最大并发连接数 |
| `idleTimeoutMs` | `number` | `300000` | 空闲超时（5 分钟） |

##### 方法

| 方法 | 说明 |
|------|------|
| `connect(options)` | 创建新连接，返回连接 ID |
| `close(connectionId)` | 关闭指定连接 |
| `closeAll()` | 关闭所有连接 |
| `getStatus(connectionId)` | 获取连接状态 |
| `getClient(connectionId)` | 获取 ClawlineClient 实例 |
| `getActiveConnectionIds()` | 获取活跃连接 ID 列表 |
| `getConnectionCount()` | 获取总连接数 |
| `sendText(connectionId, content, agentId?)` | 通过连接发送文本 |
| `selectAgent(connectionId, agentId)` | 为连接选择 Agent |
| `requestAgentList(connectionId)` | 请求 Agent 列表 |
| `getTypingAgents(connectionId)` | 获取正在输入的 Agent |

### 常量

```typescript
import { DEFAULTS } from '@clawlines/sdk';

DEFAULTS.WS_URL              // 'wss://gateway.clawlines.net/client'
DEFAULTS.MAX_RECONNECT_ATTEMPTS  // 6
DEFAULTS.MAX_ACTIVE_CONNECTIONS  // 3
DEFAULTS.IDLE_TIMEOUT_MS     // 300000 (5 分钟)
DEFAULTS.TYPING_TIMEOUT_MS   // 5000 (5 秒)
```

### 技术特点

- **纯 TypeScript**：零运行时依赖
- **平台无关**：浏览器原生 WebSocket，Node.js 需要 `ws` 包
- **ESM 输出**：ESNext 模块，ES2020 目标
- **类型安全事件系统**：不依赖 Node.js events

## License

MIT