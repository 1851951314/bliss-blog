/**
 * 原生 SSE 实时通信中心（替代重型 Socket.io，极大节省内存）
 * 负责维护 MSN 留言板的在线长连接池、心跳保活、在线人数统计与新消息实时广播。
 */
import type { ServerResponse } from 'http';

/** MSN 广播消息结构 */
export interface MsnMessageDto {
  id: number;
  nickname: string;
  avatar_id: string;
  content: string;
  is_admin: number;
  created_at: string;
}

/** 限制最大并发 SSE 连接数，保护 2G 小内存服务器免受连接洪水攻击 */
const MAX_SSE_CLIENTS = 500;

const clients = new Set<ServerResponse>();

/** 每 25 秒向所有连接发送一次注释心跳，防止代理或防火墙回收空闲连接 */
const heartbeatTimer = setInterval(() => {
  for (const res of clients) {
    try {
      res.write(': ping\n\n');
    } catch {
      clients.delete(res);
    }
  }
}, 25 * 1000);
heartbeatTimer.unref();

/**
 * 格式化并向指定响应写入一条 SSE 事件
 */
function writeEvent(res: ServerResponse, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

/**
 * 向当前所有在线客户端广播指定事件
 */
function broadcast(event: string, data: unknown): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

/**
 * 注册新的 SSE 客户端连接
 * @returns 是否注册成功（超过上限时返回 false）
 */
export function addSseClient(res: ServerResponse): boolean {
  if (clients.size >= MAX_SSE_CLIENTS) {
    return false;
  }

  clients.add(res);

  // 连接建立后立即下发初始化状态与实时在线人数
  writeEvent(res, 'init', { onlineCount: clients.size });
  broadcast('online', { count: clients.size });

  // 监听断开并同步更新全站在线人数
  const cleanup = () => {
    if (clients.delete(res)) {
      broadcast('online', { count: clients.size });
    }
  };
  res.on('close', cleanup);
  res.on('error', cleanup);

  return true;
}

/**
 * 广播新发布的 MSN 留言
 */
export function broadcastMsnMessage(message: MsnMessageDto): void {
  broadcast('message', message);
}

/**
 * 广播被管理员删除的 MSN 留言 ID
 */
export function broadcastMsnDelete(id: number): void {
  broadcast('delete', { id });
}

/**
 * 获取当前在线人数
 */
export function getOnlineCount(): number {
  return clients.size;
}

/**
 * 优雅退出时关闭所有 SSE 长连接与定时器
 */
export function closeAllSseClients(): void {
  clearInterval(heartbeatTimer);
  for (const res of clients) {
    try {
      res.end();
    } catch {
      // 忽略关闭异常
    }
  }
  clients.clear();
}
