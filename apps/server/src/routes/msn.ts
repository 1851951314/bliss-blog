/**
 * MSN 实时留言板路由模块（REST + 原生 SSE 长连接）
 */
import type { FastifyInstance } from 'fastify';
import { getDb } from '../db';
import { getAuthAdmin, requireAdmin } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import {
  addSseClient,
  broadcastMsnDelete,
  broadcastMsnMessage,
  type MsnMessageDto
} from '../services/sseHub';

const ALLOWED_AVATARS = new Set([
  'msn-blue',
  'msn-green',
  'msn-cat',
  'msn-dog',
  'msn-duck',
  'msn-star',
  'msn-coffee',
  'msn-alien'
]);

export async function msnRoutes(app: FastifyInstance): Promise<void> {
  // 留言限流：同一 IP 每分钟最多发送 12 条
  const postLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 12,
    keyPrefix: 'msn-post'
  });

  /**
   * GET /api/msn/messages — 获取最近 100 条留言（按时间正序便于聊天窗口阅读）
   */
  app.get('/api/msn/messages', async () => {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT id, nickname, avatar_id, content, is_admin, created_at
         FROM messages
         ORDER BY id DESC
         LIMIT 100`
      )
      .all() as MsnMessageDto[];
    rows.reverse();
    return { items: rows };
  });

  /**
   * POST /api/msn/messages — 发表新留言并立即通过 SSE 广播至所有在线访客
   */
  app.post('/api/msn/messages', { preHandler: postLimiter }, async (request, reply) => {
    const body = (request.body || {}) as {
      nickname?: string;
      avatar_id?: string;
      content?: string;
    };

    const admin = getAuthAdmin(request);
    const rawNickname = typeof body.nickname === 'string' ? body.nickname.trim() : '';
    const nickname = (rawNickname || (admin ? admin.username : '匿名访客')).slice(0, 24);
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const avatarId =
      typeof body.avatar_id === 'string' && ALLOWED_AVATARS.has(body.avatar_id)
        ? body.avatar_id
        : 'msn-blue';

    if (!content) {
      return reply.code(400).send({ error: '留言内容不能为空' });
    }
    if (content.length > 500) {
      return reply.code(400).send({ error: '留言内容不能超过 500 个字符' });
    }

    const db = getDb();
    const createdAt = new Date().toISOString();
    const isAdminFlag = admin ? 1 : 0;

    const result = db
      .prepare(
        `INSERT INTO messages (nickname, avatar_id, content, is_admin, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(nickname, avatarId, content, isAdminFlag, createdAt);

    const message: MsnMessageDto = {
      id: Number(result.lastInsertRowid),
      nickname,
      avatar_id: avatarId,
      content,
      is_admin: isAdminFlag,
      created_at: createdAt
    };

    // 实时推送至所有在线 SSE 客户端
    broadcastMsnMessage(message);

    return reply.code(201).send({ item: message });
  });

  /**
   * DELETE /api/msn/messages/:id — 删除留言（仅管理员）
   */
  app.delete('/api/msn/messages/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的留言 ID' });
    }

    const db = getDb();
    db.prepare('DELETE FROM messages WHERE id = ?').run(id);
    broadcastMsnDelete(id);
    return { ok: true };
  });

  /**
   * GET /api/msn/stream — 建立原生 SSE 长连接接收新消息与在线人数更新
   */
  app.get('/api/msn/stream', async (_request, reply) => {
    // 接管底层 HTTP 响应对象，避免 Fastify 自动结束连接
    reply.hijack();

    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    // 建议浏览器断线后 3 秒重连
    raw.write('retry: 3000\n\n');

    const accepted = addSseClient(raw);
    if (!accepted) {
      raw.write(`event: error\ndata: ${JSON.stringify({ error: '当前在线连接数已达上限' })}\n\n`);
      raw.end();
    }
  });
}
