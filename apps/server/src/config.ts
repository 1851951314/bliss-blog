/**
 * 后端全局配置模块
 * 集中读取环境变量并提供安全合理的默认值，方便本地零配置启动与 Debian 13 生产部署。
 */
import path from 'path';

// 统一计算运行期数据目录，兼容源码运行（tsx src/index.ts）与编译运行（node dist/index.js）
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../data');

export const config = {
  /** 运行环境 */
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',

  /** HTTP 监听地址与端口 */
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT || 3001),

  /** SQLite 与上传文件根目录 */
  dataDir: process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : DEFAULT_DATA_DIR,
  uploadDir: process.env.DATA_DIR
    ? path.join(path.resolve(process.env.DATA_DIR), 'uploads')
    : path.join(DEFAULT_DATA_DIR, 'uploads'),
  dbPath: process.env.DATA_DIR
    ? path.join(path.resolve(process.env.DATA_DIR), 'xp-blog.db')
    : path.join(DEFAULT_DATA_DIR, 'xp-blog.db'),

  /** 首次初始化默认管理员凭据（生产环境务必通过 .env 覆盖） */
  defaultAdminUsername: process.env.ADMIN_USERNAME || 'admin',
  defaultAdminPassword: process.env.ADMIN_PASSWORD || 'xpblog123',

  /** HMAC-SHA256 会话签名密钥（生产环境务必设置为长随机字符串） */
  sessionSecret: process.env.SESSION_SECRET || 'xp-blog-dev-session-secret-change-me-in-production',
  sessionCookieName: 'xp_session',
  /** 会话有效期：7 天（单位：毫秒） */
  sessionMaxAgeMs: 7 * 24 * 60 * 60 * 1000,

  /** 站点元数据，用于生成 RSS 2.0 订阅源 */
  siteUrl: (process.env.SITE_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  siteTitle: process.env.SITE_TITLE || 'XP Web OS - 复古个人博客',
  siteDesc: process.env.SITE_DESC || '轻量级、动态全栈 Windows XP 风格个人博客与复古桌面系统'
};
