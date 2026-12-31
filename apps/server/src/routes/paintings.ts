/**
 * 画图涂鸦画廊路由模块
 * 上传校验文件头魔数与 200KB 体积上限，支持访客浏览与管理员审核删除。
 */
import type { FastifyInstance } from 'fastify';
import { getDb } from '../db';
import { requireAdmin } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import {
  MAX_PAINTING_BYTES,
  safeDeleteUploadedFile,
  saveValidatedImage
} from '../utils/fileValidation';

interface PaintingRow {
  id: number;
  author: string;
  title: string;
  image_url: string;
  width: number;
  height: number;
  created_at: string;
}

export async function paintingRoutes(app: FastifyInstance): Promise<void> {
  // 上传涂鸦限流：同一 IP 每 5 分钟最多上传 8 幅
  const uploadLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 8,
    keyPrefix: 'painting-upload'
  });

  /** GET /api/paintings — 获取最新 60 幅访客涂鸦 */
  app.get('/api/paintings', async () => {
    const db = getDb();
    const items = db
      .prepare('SELECT * FROM paintings ORDER BY id DESC LIMIT 60')
      .all() as PaintingRow[];
    return { items };
  });

  /** POST /api/paintings — 上传 WebP/PNG 涂鸦到画廊 */
  app.post('/api/paintings', { preHandler: uploadLimiter }, async (request, reply) => {
    try {
      const parts = request.parts({
        limits: {
          fileSize: MAX_PAINTING_BYTES,
          files: 1,
          fields: 10
        }
      });

      let imageBuffer: Buffer | null = null;
      let author = '匿名画手';
      let title = '无题涂鸦';
      let width = 480;
      let height = 320;

      for await (const part of parts) {
        if (part.type === 'file') {
          imageBuffer = await part.toBuffer();
        } else {
          const val = String(part.value || '').trim();
          if (part.fieldname === 'author' && val) author = val.slice(0, 24);
          if (part.fieldname === 'title' && val) title = val.slice(0, 40);
          if (part.fieldname === 'width') {
            const w = Number(val);
            if (Number.isFinite(w) && w > 0 && w <= 2000) width = Math.round(w);
          }
          if (part.fieldname === 'height') {
            const h = Number(val);
            if (Number.isFinite(h) && h > 0 && h <= 2000) height = Math.round(h);
          }
        }
      }

      if (!imageBuffer) {
        return reply.code(400).send({ error: '请先绘制并提交涂鸦图片' });
      }

      const imageUrl = saveValidatedImage(imageBuffer, {
        maxBytes: MAX_PAINTING_BYTES,
        allowedExts: ['webp', 'png'],
        prefix: 'paint'
      });

      const db = getDb();
      const createdAt = new Date().toISOString();
      const result = db
        .prepare(
          `INSERT INTO paintings (author, title, image_url, width, height, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(author, title, imageUrl, width, height, createdAt);

      const item = db
        .prepare('SELECT * FROM paintings WHERE id = ?')
        .get(result.lastInsertRowid) as PaintingRow;
      return reply.code(201).send({ item });
    } catch (err) {
      const message = err instanceof Error ? err.message : '涂鸦上传失败';
      return reply.code(400).send({ error: message });
    }
  });

  /** DELETE /api/paintings/:id — 删除涂鸦记录与对应图片文件（仅管理员） */
  app.delete('/api/paintings/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的涂鸦 ID' });
    }

    const db = getDb();
    const row = db.prepare('SELECT * FROM paintings WHERE id = ?').get(id) as PaintingRow | undefined;
    if (!row) {
      return reply.code(404).send({ error: '未找到指定涂鸦' });
    }

    db.prepare('DELETE FROM paintings WHERE id = ?').run(id);
    safeDeleteUploadedFile(row.image_url);
    return { ok: true };
  });
}
