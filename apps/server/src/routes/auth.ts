/**
 * 管理员认证路由模块
 * 提供登录、注销与当前会话状态查询接口，使用签名 HttpOnly + SameSite=Lax Cookie。
 */
import type { FastifyInstance } from 'fastify';
import { config } from '../config';
import { getDb } from '../db';
import { getAuthAdmin } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import { signSessionToken, verifyPassword } from '../utils/crypto';

interface AdminRow {
  id: number;
  username: string;
  password_hash: string;
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // 登录防暴力破解限流：同一 IP 15 分钟内最多尝试 20 次
  const loginLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    keyPrefix: 'auth-login'
  });

  /**
   * POST /api/auth/login — 管理员登录并签发 HttpOnly Cookie
   */
  app.post('/api/auth/login', { preHandler: loginLimiter }, async (request, reply) => {
    const body = (request.body || {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username || !password) {
      return reply.code(400).send({ error: '请输入用户名和密码' });
    }

    const db = getDb();
    const admin = db
      .prepare('SELECT id, username, password_hash FROM admin_auth WHERE username = ?')
      .get(username) as AdminRow | undefined;

    if (!admin || !verifyPassword(password, admin.password_hash)) {
      return reply.code(401).send({ error: '用户名或密码错误' });
    }

    const token = signSessionToken({
      id: admin.id,
      username: admin.username,
      exp: Date.now() + config.sessionMaxAgeMs
    });

    reply.setCookie(config.sessionCookieName, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
      maxAge: Math.floor(config.sessionMaxAgeMs / 1000)
    });

    return {
      ok: true,
      user: { id: admin.id, username: admin.username }
    };
  });

  /**
   * POST /api/auth/logout — 管理员注销登录并清理 Cookie
   */
  app.post('/api/auth/logout', async (_request, reply) => {
    reply.clearCookie(config.sessionCookieName, { path: '/' });
    return { ok: true };
  });

  /**
   * GET /api/auth/me — 查询当前管理员登录态
   */
  app.get('/api/auth/me', async (request) => {
    const admin = getAuthAdmin(request);
    if (!admin) {
      return { authenticated: false, user: null };
    }
    return {
      authenticated: true,
      user: { id: admin.id, username: admin.username }
    };
  });
}
