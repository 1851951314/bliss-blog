/**
 * 内存级 IP 滑动窗口限流中间件
 * 针对小内存服务器设计：使用轻量 Map 记录请求计数，并定时清理过期记录避免内存泄漏。
 */
import type { FastifyReply, FastifyRequest } from 'fastify';

interface Bucket {
  count: number;
  resetAt: number;
}

const allStores: Array<Map<string, Bucket>> = [];

// 每 5 分钟自动清理一次过期的限流桶
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const store of allStores) {
    for (const [key, bucket] of store) {
      if (now >= bucket.resetAt) {
        store.delete(key);
      }
    }
  }
}, 5 * 60 * 1000);
cleanupTimer.unref();

/**
 * 提取真实客户端 IP（优先尊重反向代理 Caddy 转发的 X-Forwarded-For 第一段）
 */
export function getClientIp(request: FastifyRequest): string {
  const xff = request.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    return xff.split(',')[0].trim();
  }
  return request.ip || 'unknown';
}

/**
 * 创建一个 Fastify preHandler 限流钩子
 * @param options.windowMs 时间窗口（毫秒）
 * @param options.max 窗口内最大允许请求数
 * @param options.keyPrefix 业务命名空间前缀
 */
export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
}) {
  const store = new Map<string, Bucket>();
  allStores.push(store);

  return async function rateLimitPreHandler(request: FastifyRequest, reply: FastifyReply) {
    const ip = getClientIp(request);
    const key = `${options.keyPrefix}:${ip}`;
    const now = Date.now();
    const current = store.get(key);

    if (!current || now >= current.resetAt) {
      store.set(key, { count: 1, resetAt: now + options.windowMs });
      return;
    }

    if (current.count >= options.max) {
      const retrySec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      reply.header('Retry-After', String(retrySec));
      return reply.code(429).send({
        error: `操作过于频繁，请在 ${retrySec} 秒后重试`
      });
    }

    current.count += 1;
  };
}
