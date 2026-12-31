/**
 * 千千静听歌单路由模块
 */
import type { FastifyInstance } from 'fastify';
import { getDb } from '../db';
import { requireAdmin } from '../middleware/auth';

interface TrackRow {
  id: number;
  title: string;
  artist: string;
  audio_url: string;
  lrc_content: string;
  sort_order: number;
}

export async function trackRoutes(app: FastifyInstance): Promise<void> {
  /** GET /api/tracks — 获取全部播放列表曲目 */
  app.get('/api/tracks', async () => {
    const db = getDb();
    const items = db
      .prepare('SELECT * FROM tracks ORDER BY sort_order ASC, id ASC')
      .all() as TrackRow[];
    return { items };
  });

  /** POST /api/tracks — 新增曲目（仅管理员） */
  app.post('/api/tracks', { preHandler: requireAdmin }, async (request, reply) => {
    const body = (request.body || {}) as {
      title?: string;
      artist?: string;
      audio_url?: string;
      lrc_content?: string;
      sort_order?: number;
    };

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const audioUrl = typeof body.audio_url === 'string' ? body.audio_url.trim() : '';
    if (!title || !audioUrl) {
      return reply.code(400).send({ error: '曲目标题和音频地址不能为空' });
    }

    const artist = typeof body.artist === 'string' ? body.artist.trim() || '未知艺术家' : '未知艺术家';
    const lrcContent = typeof body.lrc_content === 'string' ? body.lrc_content : '';
    const sortOrder = Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0;

    const db = getDb();
    const result = db
      .prepare(
        'INSERT INTO tracks (title, artist, audio_url, lrc_content, sort_order) VALUES (?, ?, ?, ?, ?)'
      )
      .run(title, artist, audioUrl, lrcContent, sortOrder);

    const item = db.prepare('SELECT * FROM tracks WHERE id = ?').get(result.lastInsertRowid) as TrackRow;
    return reply.code(201).send({ item });
  });

  /** PUT /api/tracks/:id — 更新曲目（仅管理员） */
  app.put('/api/tracks/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的曲目 ID' });
    }

    const db = getDb();
    const current = db.prepare('SELECT * FROM tracks WHERE id = ?').get(id) as TrackRow | undefined;
    if (!current) {
      return reply.code(404).send({ error: '未找到指定曲目' });
    }

    const body = (request.body || {}) as Partial<TrackRow>;
    const title = typeof body.title === 'string' ? body.title.trim() || current.title : current.title;
    const artist = typeof body.artist === 'string' ? body.artist.trim() || current.artist : current.artist;
    const audioUrl =
      typeof body.audio_url === 'string' ? body.audio_url.trim() || current.audio_url : current.audio_url;
    const lrcContent = typeof body.lrc_content === 'string' ? body.lrc_content : current.lrc_content;
    const sortOrder =
      body.sort_order !== undefined && Number.isFinite(Number(body.sort_order))
        ? Number(body.sort_order)
        : current.sort_order;

    db.prepare(
      'UPDATE tracks SET title = ?, artist = ?, audio_url = ?, lrc_content = ?, sort_order = ? WHERE id = ?'
    ).run(title, artist, audioUrl, lrcContent, sortOrder, id);

    const item = db.prepare('SELECT * FROM tracks WHERE id = ?').get(id) as TrackRow;
    return { item };
  });

  /** DELETE /api/tracks/:id — 删除曲目（仅管理员） */
  app.delete('/api/tracks/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的曲目 ID' });
    }
    const db = getDb();
    db.prepare('DELETE FROM tracks WHERE id = ?').run(id);
    return { ok: true };
  });
}
