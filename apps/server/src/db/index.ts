/**
 * SQLite 数据库连接与表结构初始化模块
 * 使用 better-sqlite3（同步 C++ 绑定，低内存占用、极高读写吞吐，非常适合单机 2核2G 环境）。
 */
import fs from 'fs';
import Database from 'better-sqlite3';
import { config } from '../config';

/** 全局单例数据库实例 */
let dbInstance: Database.Database | null = null;

/**
 * 获取已初始化的 SQLite 实例
 */
export function getDb(): Database.Database {
  if (!dbInstance) {
    throw new Error('数据库尚未初始化，请先调用 initDatabase()');
  }
  return dbInstance;
}

/**
 * 初始化目录、连接数据库、应用性能 PRAGMA 并自动创建 7 张核心业务表
 */
export function initDatabase(): Database.Database {
  if (dbInstance) return dbInstance;

  // 确保数据与上传目录存在
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.uploadDir, { recursive: true });

  const db = new Database(config.dbPath);

  // 应用规定的 SQLite 性能与并发参数
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('cache_size = -8000'); // 约 8MB 页缓存，兼顾小内存与查询性能
  db.pragma('busy_timeout = 5000');

  // 自动创建 7 张核心表与联合索引
  db.exec(`
    -- 1. 博客文章与回收站碎碎念表
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      content_md TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published', 'draft', 'trash')),
      views INTEGER NOT NULL DEFAULT 0,
      likes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_posts_status_created ON posts(status, created_at DESC);

    -- 8. 文章底部 BBS 评论表
    CREATE TABLE IF NOT EXISTS post_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      nickname TEXT NOT NULL,
      avatar_id TEXT NOT NULL DEFAULT 'msn-blue',
      content TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_post_comments_post_id ON post_comments(post_id, id ASC);

    -- 9. 暴风影音精选片单表（支持 B站 / YouTube / 直链）
    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'bilibili' CHECK(source_type IN ('bilibili', 'youtube', 'url')),
      video_url TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    -- 2. MSN 实时留言板消息表
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nickname TEXT NOT NULL,
      avatar_id TEXT NOT NULL DEFAULT 'msn-blue',
      content TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    -- 3. 扫雷全站英雄榜表 + (difficulty, duration_ms) 联合索引
    CREATE TABLE IF NOT EXISTS minesweeper_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nickname TEXT NOT NULL,
      difficulty TEXT NOT NULL CHECK(difficulty IN ('easy', 'medium', 'hard')),
      duration_ms INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_minesweeper_difficulty_duration
      ON minesweeper_scores(difficulty, duration_ms ASC);

    -- 4. 画图涂鸦画廊表
    CREATE TABLE IF NOT EXISTS paintings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '无题涂鸦',
      image_url TEXT NOT NULL,
      width INTEGER NOT NULL DEFAULT 480,
      height INTEGER NOT NULL DEFAULT 320,
      created_at TEXT NOT NULL
    );

    -- 5. 千千静听歌单表
    CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      artist TEXT NOT NULL DEFAULT '未知艺术家',
      audio_url TEXT NOT NULL,
      lrc_content TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    -- 6. IE6 友链与收藏书签表
    CREATE TABLE IF NOT EXISTS links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '友情链接',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    -- 7. 管理员认证表
    CREATE TABLE IF NOT EXISTS admin_auth (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL
    );
  `);

  // 对旧版已存在的数据库执行幂等字段迁移（启用外键并补充 posts.likes 列）
  db.pragma('foreign_keys = ON');
  const postColumns = db.prepare('PRAGMA table_info(posts)').all() as Array<{ name: string }>;
  if (!postColumns.some((col) => col.name === 'likes')) {
    db.exec('ALTER TABLE posts ADD COLUMN likes INTEGER NOT NULL DEFAULT 0');
    console.info('[DB] 已自动迁移：为 posts 表新增 likes 点赞列');
  }

  dbInstance = db;
  return db;
}

/**
 * 关闭数据库连接（用于进程收到退出信号时安全落盘 WAL）
 */
export function closeDatabase(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // 忽略重复关闭异常
    }
    dbInstance = null;
  }
}
