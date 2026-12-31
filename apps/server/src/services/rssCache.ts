/**
 * RSS 2.0 订阅 XML 内存缓存服务
 * 仅在文章增、删、改时失效缓存并按需重建，平时请求直接从内存返回字符串，零数据库压力。
 */
import { config } from '../config';
import { getDb } from '../db';

let cachedXml: string | null = null;

/**
 * XML 特殊字符转义，防止标题或摘要中含 & / < / > 导致订阅源解析失败
 */
function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface RssPostRow {
  slug: string;
  title: string;
  summary: string;
  content_md: string;
  created_at: string;
  updated_at: string;
}

/**
 * 从数据库读取最新 20 篇已发布文章并构建标准 RSS 2.0 XML
 */
function buildRssXml(): string {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT slug, title, summary, content_md, created_at, updated_at
       FROM posts
       WHERE status = 'published'
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .all() as RssPostRow[];

  const lastBuildDate =
    rows.length > 0 ? new Date(rows[0].updated_at || rows[0].created_at).toUTCString() : new Date().toUTCString();

  const itemsXml = rows
    .map((post) => {
      const link = `${config.siteUrl}/post/${encodeURIComponent(post.slug)}`;
      // 优先使用文章摘要，缺省时截取正文前 240 字作为纯文本简介
      const descText = (post.summary || post.content_md.replace(/[#>*_`[\]-]/g, '')).slice(0, 240);
      const pubDate = new Date(post.created_at).toUTCString();
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <description>${escapeXml(descText)}</description>
      <pubDate>${pubDate}</pubDate>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(config.siteTitle)}</title>
    <link>${escapeXml(config.siteUrl)}</link>
    <description>${escapeXml(config.siteDesc)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
${itemsXml}
  </channel>
</rss>
`;
}

/**
 * 获取缓存的 RSS 2.0 XML 字符串
 */
export function getRssXml(): string {
  if (cachedXml === null) {
    cachedXml = buildRssXml();
  }
  return cachedXml;
}

/**
 * 使 RSS 内存缓存失效（在文章增删改后调用）
 */
export function invalidateRssCache(): void {
  cachedXml = null;
}
