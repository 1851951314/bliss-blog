/**
 * 文件上传安全校验工具模块
 * 通过文件头魔数（Magic Bytes）识别真实图片格式，杜绝伪造扩展名或 MIME 类型上传。
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../config';

/** 检测出的图片格式信息 */
export interface DetectedImageType {
  ext: 'png' | 'jpg' | 'gif' | 'webp';
  mime: string;
}

/** 涂鸦作品最大允许体积：200KB */
export const MAX_PAINTING_BYTES = 200 * 1024;
/** 博客配图最大允许体积：3MB */
export const MAX_BLOG_IMAGE_BYTES = 3 * 1024 * 1024;

/**
 * 读取 Buffer 前 12 字节判断真实图片类型
 * 支持 PNG / JPEG / GIF / WebP，无法识别时返回 null
 */
export function detectImageMagicBytes(buf: Buffer): DetectedImageType | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // GIF: GIF87a 或 GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  return null;
}

/**
 * 校验并保存上传图片到本地 UPLOAD_DIR
 * @param buffer 图片二进制数据
 * @param options 体积上限、允许扩展名与文件名前缀
 * @returns 可直接用于前端访问的相对 URL（如 /uploads/blog-xxx.webp）
 */
export function saveValidatedImage(
  buffer: Buffer,
  options: {
    maxBytes: number;
    allowedExts: ReadonlyArray<DetectedImageType['ext']>;
    prefix: string;
  }
): string {
  if (buffer.length === 0) {
    throw new Error('上传文件不能为空');
  }
  if (buffer.length > options.maxBytes) {
    const limitLabel =
      options.maxBytes >= 1024 * 1024
        ? `${(options.maxBytes / 1024 / 1024).toFixed(0)}MB`
        : `${Math.round(options.maxBytes / 1024)}KB`;
    throw new Error(`图片体积超出上限（最大允许 ${limitLabel}）`);
  }

  const detected = detectImageMagicBytes(buffer);
  if (!detected || !options.allowedExts.includes(detected.ext)) {
    throw new Error('不支持的图片格式或文件头校验失败');
  }

  fs.mkdirSync(config.uploadDir, { recursive: true });
  const randomName = `${options.prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
  const targetPath = path.join(config.uploadDir, randomName);
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/${randomName}`;
}

/**
 * 安全删除 UPLOAD_DIR 内的文件（防止路径穿越攻击）
 */
export function safeDeleteUploadedFile(imageUrl: string): void {
  if (!imageUrl.startsWith('/uploads/')) return;
  const filename = path.basename(imageUrl.slice('/uploads/'.length));
  if (!filename || filename === '.' || filename === '..') return;
  const fullPath = path.resolve(config.uploadDir, filename);
  const uploadRoot = path.resolve(config.uploadDir);
  if (!fullPath.startsWith(uploadRoot + path.sep)) return;
  try {
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch {
    // 清理旧文件失败不阻断数据库删除主流程
  }
}
