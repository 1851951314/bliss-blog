/**
 * 管理员 Cookie 鉴权中间件
 * 从签名的 HttpOnly Cookie 中解析当前管理员身份，并提供强鉴权守卫 requireAdmin。
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config';
import { verifySessionToken, type SessionPayload } from '../utils/crypto';

/**
 * 可选解析当前请求的管理员身份；未登录或签名无效时返回 null
 */
export function getAuthAdmin(request: FastifyRequest): SessionPayload | null {
  const token = request.cookies?.[config.sessionCookieName];
  return verifySessionToken(token);
}

/**
 * Fastify preHandler：要求请求必须携带合法管理员会话 Cookie
 */
export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const admin = getAuthAdmin(request);
  if (!admin) {
    return reply.code(401).send({ error: '需要管理员登录权限，请先登录' });
  }
}
