/**
 * 密码哈希与会话签名工具模块
 * 完全基于 Node.js 原生 crypto 模块实现，零第三方加密依赖：
 *  - 密码存储使用 crypto.scrypt + 16 字节随机盐 + timingSafeEqual 校验，抗彩虹表与时序攻击
 *  - 会话 Cookie 使用 Base64URL 载荷 + HMAC-SHA256 签名，无服务端会话表，节省内存
 */
import crypto from 'crypto';
import { config } from '../config';

/** 会话载荷结构 */
export interface SessionPayload {
  id: number;
  username: string;
  /** 过期时间戳（毫秒） */
  exp: number;
}

/**
 * 使用 scrypt 生成密码哈希
 * 返回格式：`<16字节盐Hex>:<64字节哈希Hex>`
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * 校验明文密码与已存储哈希是否匹配（使用常量时间比较防止时序侧信道攻击）
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;

  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const expected = Buffer.from(keyHex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

/**
 * 计算 HMAC-SHA256 Base64URL 签名
 */
function signRaw(data: string): string {
  return crypto
    .createHmac('sha256', config.sessionSecret)
    .update(data)
    .digest('base64url');
}

/**
 * 签发管理员会话 Token（格式：`<payloadBase64Url>.<signatureBase64Url>`）
 */
export function signSessionToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signRaw(encoded);
  return `${encoded}.${signature}`;
}

/**
 * 验签并解析会话 Token；任何格式异常、签名错误或已过期均返回 null
 */
export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  try {
    const expectedSig = signRaw(encoded);
    const bufProvided = Buffer.from(providedSig, 'utf8');
    const bufExpected = Buffer.from(expectedSig, 'utf8');
    if (bufProvided.length !== bufExpected.length) return null;
    if (!crypto.timingSafeEqual(bufProvided, bufExpected)) return null;

    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (
      typeof payload.id !== 'number' ||
      typeof payload.username !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}
