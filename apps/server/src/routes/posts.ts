/**
 * 博客文章、回收站与配图上传路由模块
 */
import crypto from 'crypto';
import type { FastifyInstance } from 'fastify';
import { getDb } from '../db';
import { getAuthAdmin, requireAdmin } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimit';
import { invalidateRssCache } from '../services/rssCache';
import { MAX_BLOG_IMAGE_BYTES, saveValidatedImage } from '../utils/fileValidation';

type PostStatus = 'published' | 'draft' | 'trash';

interface PostRow {
  id: number;
  slug: string;
  title: string;
  content_md: string;
  summary: string;
  tags_json: string;
  status: PostStatus;
  views: number;
  likes: number;
  created_at: string;
  updated_at: string;
}

interface PostCommentRow {
  id: number;
  post_id: number;
  nickname: string;
  avatar_id: string;
  content: string;
  is_admin: number;
  created_at: string;
}

const ALLOWED_COMMENT_AVATARS = new Set([
  'msn-blue',
  'msn-green',
  'msn-cat',
  'msn-dog',
  'msn-duck',
  'msn-star',
  'msn-coffee',
  'msn-alien'
]);

/** 安全解析标签 JSON 数组 */
function parseTags(tagsJson: string): string[] {
  try {
    const parsed = JSON.parse(tagsJson);
    if (Array.isArray(parsed)) {
      return parsed.map((t) => String(t).trim()).filter(Boolean);
    }
  } catch {
    // 忽略损坏 JSON，回退为空数组
  }
  return [];
}

/** 将数据库行转换为对外返回的 DTO */
function toPostDto(row: PostRow, includeContent: boolean) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    tags: parseTags(row.tags_json),
    status: row.status,
    views: row.views,
    likes: row.likes ?? 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
    ...(includeContent ? { content_md: row.content_md } : {})
  };
}

/** 规范化文章 Slug（支持英文与数字连字符；全中文标题自动生成可读短 ID） */
function normalizeSlug(raw: string | undefined, fallbackTitle: string): string {
  const source = (raw && raw.trim()) || fallbackTitle;
  const cleaned = source
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  // 若包含非 ASCII 或过短，保留安全 ASCII 短串确保 URL 兼容性极佳
  const asciiOnly = cleaned.replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (asciiOnly.length >= 3) {
    return asciiOnly.slice(0, 80);
  }
  return `post-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
}

export async function postRoutes(app: FastifyInstance): Promise<void> {
  /**
   * GET /api/posts — 文章列表查询（支持 status / tag / q / month / sort / includeContent）
   * 注：访客仅可查看 published 与 trash（回收站废稿碎碎念），draft 仅管理员可见。
   */
  app.get('/api/posts', async (request) => {
    const query = (request.query || {}) as {
      status?: string;
      tag?: string;
      q?: string;
      month?: string;
      sort?: string;
      includeContent?: string;
    };

    const isAdmin = Boolean(getAuthAdmin(request));
    const requestedStatus = query.status || 'published';
    const includeContent = query.includeContent === '1' && isAdmin;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (requestedStatus === 'all') {
      if (!isAdmin) {
        conditions.push("status IN ('published', 'trash')");
      }
    } else if (requestedStatus === 'draft') {
      if (!isAdmin) {
        return { items: [], tags: [], months: [] };
      }
      conditions.push("status = 'draft'");
    } else if (requestedStatus === 'trash') {
      conditions.push("status = 'trash'");
    } else {
      conditions.push("status = 'published'");
    }

    if (query.q && query.q.trim()) {
      const keyword = `%${query.q.trim()}%`;
      conditions.push('(title LIKE ? OR summary LIKE ? OR content_md LIKE ? OR tags_json LIKE ?)');
      params.push(keyword, keyword, keyword, keyword);
    }

    if (query.month && /^\d{4}-\d{2}$/.test(query.month)) {
      conditions.push('substr(created_at, 1, 7) = ?');
      params.push(query.month);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let orderSql = 'ORDER BY created_at DESC';
    switch (query.sort) {
      case 'oldest':
        orderSql = 'ORDER BY created_at ASC';
        break;
      case 'views':
        orderSql = 'ORDER BY views DESC, created_at DESC';
        break;
      case 'title':
        orderSql = 'ORDER BY title ASC';
        break;
      default:
        orderSql = 'ORDER BY created_at DESC';
    }

    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM posts ${whereSql} ${orderSql}`)
      .all(...params) as PostRow[];

    // 在内存中精确过滤标签（避免 SQLite LIKE 子串误匹配）
    const tagFilter = query.tag?.trim();
    const filteredRows = tagFilter
      ? rows.filter((row) => parseTags(row.tags_json).includes(tagFilter))
      : rows;

    // 同步汇总已发布文章的标签统计与归档月份，供“我的文档”左侧任务面板直接渲染
    const statsRows = db
      .prepare("SELECT tags_json, created_at FROM posts WHERE status = 'published'")
      .all() as Array<{ tags_json: string; created_at: string }>;

    const tagCounts = new Map<string, number>();
    const monthCounts = new Map<string, number>();
    for (const r of statsRows) {
      for (const t of parseTags(r.tags_json)) {
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
      const m = r.created_at.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) {
        monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
      }
    }

    const tags = Array.from(tagCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));

    const months = Array.from(monthCounts.entries())
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => b.month.localeCompare(a.month));

    return {
      items: filteredRows.map((row) => toPostDto(row, includeContent)),
      tags,
      months
    };
  });

  /**
   * GET /api/posts/random — 随机返回一篇已发布文章（供瑞星小狮子气泡推荐）
   * 注意：必须在 /api/posts/:slug 之前注册，防止 'random' 被当作 slug 匹配。
   */
  app.get('/api/posts/random', async () => {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT * FROM posts
         WHERE status = 'published'
         ORDER BY RANDOM()
         LIMIT 1`
      )
      .get() as PostRow | undefined;

    if (!row) {
      return { item: null };
    }
    return { item: toPostDto(row, false) };
  });

  /**
   * GET /api/posts/:slug — 获取单篇文章详情（已发布文章阅读量自动 +1）
   */
  app.get('/api/posts/:slug', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const db = getDb();
    const row = db.prepare('SELECT * FROM posts WHERE slug = ?').get(slug) as PostRow | undefined;

    if (!row) {
      return reply.code(404).send({ error: '文章不存在或已被删除' });
    }

    const isAdmin = Boolean(getAuthAdmin(request));
    if (row.status === 'draft' && !isAdmin) {
      return reply.code(403).send({ error: '草稿文章仅站长可见' });
    }

    // 仅对访客正常阅读或已发布文章累加阅读计数（管理员带 ?preview=1 时不计）
    const query = (request.query || {}) as { preview?: string };
    if (row.status === 'published' && query.preview !== '1') {
      db.prepare('UPDATE posts SET views = views + 1 WHERE id = ?').run(row.id);
      row.views += 1;
    }

    return { item: toPostDto(row, true) };
  });

  /**
   * POST /api/posts — 创建新文章（仅管理员）
   */
  app.post('/api/posts', { preHandler: requireAdmin }, async (request, reply) => {
    const body = (request.body || {}) as {
      slug?: string;
      title?: string;
      content_md?: string;
      summary?: string;
      tags?: string[] | string;
      status?: PostStatus;
    };

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const contentMd = typeof body.content_md === 'string' ? body.content_md : '';
    if (!title) {
      return reply.code(400).send({ error: '文章标题不能为空' });
    }

    const tags = Array.isArray(body.tags)
      ? body.tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof body.tags === 'string'
        ? body.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean)
        : [];

    const status: PostStatus =
      body.status === 'draft' || body.status === 'trash' ? body.status : 'published';

    const db = getDb();
    let slug = normalizeSlug(body.slug, title);
    // 若 slug 重复则自动追加短随机后缀，避免用户手工排查冲突
    const existing = db.prepare('SELECT id FROM posts WHERE slug = ?').get(slug);
    if (existing) {
      slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const summary =
      typeof body.summary === 'string' && body.summary.trim()
        ? body.summary.trim().slice(0, 300)
        : contentMd.replace(/[#>*_`[\]()-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO posts (slug, title, content_md, summary, tags_json, status, views, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(slug, title, contentMd, summary, JSON.stringify(tags), status, now, now);

    invalidateRssCache();

    const created = db.prepare('SELECT * FROM posts WHERE id = ?').get(result.lastInsertRowid) as PostRow;
    return reply.code(201).send({ item: toPostDto(created, true) });
  });

  /**
   * PUT /api/posts/:id — 更新文章（仅管理员）
   */
  app.put('/api/posts/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的文章 ID' });
    }

    const db = getDb();
    const current = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as PostRow | undefined;
    if (!current) {
      return reply.code(404).send({ error: '未找到指定文章' });
    }

    const body = (request.body || {}) as {
      slug?: string;
      title?: string;
      content_md?: string;
      summary?: string;
      tags?: string[] | string;
      status?: PostStatus;
    };

    const title = typeof body.title === 'string' ? body.title.trim() || current.title : current.title;
    const contentMd = typeof body.content_md === 'string' ? body.content_md : current.content_md;
    const status: PostStatus =
      body.status === 'published' || body.status === 'draft' || body.status === 'trash'
        ? body.status
        : current.status;

    let slug = current.slug;
    if (typeof body.slug === 'string' && body.slug.trim() && body.slug.trim() !== current.slug) {
      const candidate = normalizeSlug(body.slug, title);
      const conflict = db
        .prepare('SELECT id FROM posts WHERE slug = ? AND id != ?')
        .get(candidate, id);
      if (conflict) {
        return reply.code(409).send({ error: `Slug "${candidate}" 已被其他文章占用` });
      }
      slug = candidate;
    }

    const tagsJson =
      body.tags !== undefined
        ? JSON.stringify(
            Array.isArray(body.tags)
              ? body.tags.map((t) => String(t).trim()).filter(Boolean)
              : String(body.tags)
                  .split(/[,，]/)
                  .map((t) => t.trim())
                  .filter(Boolean)
          )
        : current.tags_json;

    const summary =
      typeof body.summary === 'string'
        ? body.summary.trim().slice(0, 300)
        : current.summary;

    const updatedAt = new Date().toISOString();
    db.prepare(
      `UPDATE posts
       SET slug = ?, title = ?, content_md = ?, summary = ?, tags_json = ?, status = ?, updated_at = ?
       WHERE id = ?`
    ).run(slug, title, contentMd, summary, tagsJson, status, updatedAt, id);

    invalidateRssCache();

    const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as PostRow;
    return { item: toPostDto(updated, true) };
  });

  /**
   * DELETE /api/posts/:id — 删除文章（仅管理员）
   * 规则：非回收站文章默认软删除移入 trash；传入 ?hard=1 或文章已在 trash 时物理删除。
   */
  app.delete('/api/posts/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的文章 ID' });
    }

    const query = (request.query || {}) as { hard?: string };
    const db = getDb();
    const current = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as PostRow | undefined;
    if (!current) {
      return reply.code(404).send({ error: '文章不存在' });
    }

    if (query.hard === '1' || current.status === 'trash') {
      db.prepare('DELETE FROM posts WHERE id = ?').run(id);
      invalidateRssCache();
      return { ok: true, mode: 'hard' };
    }

    db.prepare("UPDATE posts SET status = 'trash', updated_at = ? WHERE id = ?").run(
      new Date().toISOString(),
      id
    );
    invalidateRssCache();
    return { ok: true, mode: 'soft' };
  });

  /**
   * POST /api/uploads/image — 上传博客配图（仅管理员，校验 Magic Bytes 与 3MB 上限）
   */
  app.post('/api/uploads/image', { preHandler: requireAdmin }, async (request, reply) => {
    try {
      const file = await request.file({
        limits: { fileSize: MAX_BLOG_IMAGE_BYTES, files: 1 }
      });
      if (!file) {
        return reply.code(400).send({ error: '未收到图片文件' });
      }
      const buffer = await file.toBuffer();
      const url = saveValidatedImage(buffer, {
        maxBytes: MAX_BLOG_IMAGE_BYTES,
        allowedExts: ['png', 'jpg', 'gif', 'webp'],
        prefix: 'blog'
      });
      return reply.code(201).send({ url });
    } catch (err) {
      const message = err instanceof Error ? err.message : '图片上传失败';
      return reply.code(400).send({ error: message });
    }
  });

  // === 文章点赞与 BBS 评论接口 ===
  const likeLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    keyPrefix: 'post-like'
  });
  const commentLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 10,
    keyPrefix: 'post-comment'
  });

  /** POST /api/posts/:id/like — 为指定文章点赞 */
  app.post('/api/posts/:id/like', { preHandler: likeLimiter }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的文章 ID' });
    }
    const db = getDb();
    const row = db.prepare('SELECT id, likes FROM posts WHERE id = ?').get(id) as
      | { id: number; likes: number }
      | undefined;
    if (!row) {
      return reply.code(404).send({ error: '文章不存在' });
    }
    db.prepare('UPDATE posts SET likes = likes + 1 WHERE id = ?').run(id);
    return { likes: (row.likes ?? 0) + 1 };
  });

  /** GET /api/posts/:id/comments — 获取指定文章的评论列表 */
  app.get('/api/posts/:id/comments', async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的文章 ID' });
    }
    const db = getDb();
    const items = db
      .prepare(
        `SELECT id, post_id, nickname, avatar_id, content, is_admin, created_at
         FROM post_comments
         WHERE post_id = ?
         ORDER BY id ASC
         LIMIT 200`
      )
      .all(id) as PostCommentRow[];
    return { items };
  });

  /** POST /api/posts/:id/comments — 提交文章底部 BBS 评论 */
  app.post('/api/posts/:id/comments', { preHandler: commentLimiter }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的文章 ID' });
    }
    const db = getDb();
    const exists = db.prepare('SELECT id FROM posts WHERE id = ?').get(id);
    if (!exists) {
      return reply.code(404).send({ error: '文章不存在' });
    }

    const body = (request.body || {}) as {
      nickname?: string;
      avatar_id?: string;
      content?: string;
    };
    const admin = getAuthAdmin(request);
    const rawNick = typeof body.nickname === 'string' ? body.nickname.trim() : '';
    const nickname = (rawNick || (admin ? admin.username : '匿名读者')).slice(0, 24);
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const avatarId =
      typeof body.avatar_id === 'string' && ALLOWED_COMMENT_AVATARS.has(body.avatar_id)
        ? body.avatar_id
        : 'msn-blue';

    if (!content) {
      return reply.code(400).send({ error: '评论内容不能为空' });
    }
    if (content.length > 500) {
      return reply.code(400).send({ error: '评论内容不能超过 500 个字符' });
    }

    const createdAt = new Date().toISOString();
    const isAdminFlag = admin ? 1 : 0;
    const result = db
      .prepare(
        `INSERT INTO post_comments (post_id, nickname, avatar_id, content, is_admin, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, nickname, avatarId, content, isAdminFlag, createdAt);

    const item = db
      .prepare('SELECT * FROM post_comments WHERE id = ?')
      .get(result.lastInsertRowid) as PostCommentRow;
    return reply.code(201).send({ item });
  });

  /** GET /api/comments — 管理员获取全站最新评论用于审核 */
  app.get('/api/comments', { preHandler: requireAdmin }, async () => {
    const db = getDb();
    const items = db
      .prepare(
        `SELECT c.id, c.post_id, c.nickname, c.avatar_id, c.content, c.is_admin, c.created_at,
                p.title AS post_title, p.slug AS post_slug
         FROM post_comments c
         LEFT JOIN posts p ON p.id = c.post_id
         ORDER BY c.id DESC
         LIMIT 150`
      )
      .all();
    return { items };
  });

  /** DELETE /api/comments/:id — 管理员删除文章评论 */
  app.delete('/api/comments/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: '无效的评论 ID' });
    }
    const db = getDb();
    db.prepare('DELETE FROM post_comments WHERE id = ?').run(id);
    return { ok: true };
  });
}
