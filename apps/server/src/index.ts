/**
 * XP-Blog (XP Web OS) Fastify 后端主入口
 * 职责：
 *  1. 初始化 SQLite WAL 数据库与幂等 Seed 数据（含本地合成示例 WAV 音频）
 *  2. 启动 5 秒后台系统探针采样器
 *  3. 注册 Cookie、Multipart 上传、/uploads 静态直出与全部业务路由
 *  4. 监听 SIGINT / SIGTERM 实现平滑关闭
 */
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { config } from './config';
import { closeDatabase, initDatabase } from './db';
import { runSeed } from './db/seed';
import { authRoutes } from './routes/auth';
import { linkRoutes } from './routes/links';
import { minesweeperRoutes } from './routes/minesweeper';
import { msnRoutes } from './routes/msn';
import { paintingRoutes } from './routes/paintings';
import { postRoutes } from './routes/posts';
import { systemRoutes } from './routes/system';
import { trackRoutes } from './routes/tracks';
import { videoRoutes } from './routes/videos';
import { closeAllSseClients } from './services/sseHub';
import { startSystemStatsSampler, stopSystemStatsSampler } from './services/systemStats';

async function bootstrap() {
  // 1. 初始化数据库与种子数据
  initDatabase();
  runSeed();

  // 2. 启动后台系统性能探针采样（每 5 秒一次）
  startSystemStatsSampler();

  if (config.isProd && config.sessionSecret.includes('dev-session-secret')) {
    console.warn('[SECURITY] 检测到生产环境仍在使用默认 SESSION_SECRET，请尽快在 .env 中设置长随机密钥！');
  }

  // 3. 创建 Fastify 实例（关闭高频请求日志以节省小主机 CPU/IO）
  const app = Fastify({
    logger: config.isProd ? { level: 'warn' } : { level: 'info' },
    trustProxy: true,
    bodyLimit: 1024 * 1024 * 4 // 4MB 全局 JSON 体积护栏
  });

  // 4. 注册基础插件
  await app.register(cookie);
  await app.register(multipart, {
    limits: {
      fileSize: 3.5 * 1024 * 1024, // 具体业务路由再按涂鸦 200KB / 博客图 3MB 精细校验
      files: 1
    }
  });

  // 本地开发及未经过 Caddy 静态拦截的场景下，由 Fastify 直接托管 /uploads/
  await app.register(fastifyStatic, {
    root: config.uploadDir,
    prefix: '/uploads/',
    decorateReply: false,
    cacheControl: true,
    maxAge: 86400 * 7 * 1000
  });

  // 统一错误返回格式（中文提示）
  app.setErrorHandler((error, _request, reply) => {
    const statusCode =
      typeof (error as { statusCode?: number }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
    const message = error instanceof Error ? error.message : '服务器内部错误';
    if (statusCode >= 500) {
      app.log.error(error);
    }
    return reply.code(statusCode).send({ error: message });
  });

  // 健康检查接口
  app.get('/api/health', async () => ({ status: 'ok', uptime: Math.floor(process.uptime()) }));

  // 5. 注册全部业务路由
  await app.register(authRoutes);
  await app.register(postRoutes);
  await app.register(trackRoutes);
  await app.register(minesweeperRoutes);
  await app.register(msnRoutes);
  await app.register(paintingRoutes);
  await app.register(linkRoutes);
  await app.register(videoRoutes);
  await app.register(systemRoutes);

  // 6. 优雅停机处理
  const gracefulShutdown = async (signal: string) => {
    console.info(`\n[SERVER] 收到信号 ${signal}，正在安全关闭服务...`);
    stopSystemStatsSampler();
    closeAllSseClients();
    try {
      await app.close();
    } catch {
      // 忽略关闭异常
    }
    closeDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));

  // 7. 启动监听
  await app.listen({ host: config.host, port: config.port });
  console.info(`[SERVER] XP-Blog 后端已启动: http://${config.host}:${config.port}`);
}

bootstrap().catch((err) => {
  console.error('[FATAL] 后端启动失败:', err);
  process.exit(1);
});
