/**
 * 系统探针与 RSS 订阅路由模块
 */
import type { FastifyInstance } from 'fastify';
import { getRssXml } from '../services/rssCache';
import { getSystemStats } from '../services/systemStats';

export async function systemRoutes(app: FastifyInstance): Promise<void> {
  /** GET /api/system/stats — 直接返回后台 5 秒采样缓存的系统快照 */
  app.get('/api/system/stats', async () => {
    return getSystemStats();
  });

  /** GET /rss.xml — 返回内存缓存的最新 20 篇已发布文章 RSS 2.0 XML */
  app.get('/rss.xml', async (_request, reply) => {
    const xml = getRssXml();
    reply.header('Content-Type', 'application/rss+xml; charset=utf-8');
    reply.header('Cache-Control', 'public, max-age=300');
    return xml;
  });
}
