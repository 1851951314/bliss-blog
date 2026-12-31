/**
 * 扫雷防作弊一次性会话服务
 * 工作流程：
 *  1. 前端首击开始游戏时调用 startSession(difficulty)，签发唯一 sessionId 并记录服务端开始时间；
 *  2. 通关提交成绩时调用 consumeAndValidateSession(sessionId)，一次性取出并立即删除；
 *  3. 完全使用服务端耗时计算成绩，拦截低于物理极限的作弊成绩（初级<1s、中级<8s、高级<20s）。
 */
import crypto from 'crypto';

export type MinesweeperDifficulty = 'easy' | 'medium' | 'hard';

interface GameSession {
  difficulty: MinesweeperDifficulty;
  startTime: number;
}

/** 会话最长存活时间：1 小时 */
const SESSION_TTL_MS = 60 * 60 * 1000;

/** 各难度最低合理通关耗时阈值（毫秒），低于该值直接判定为异常作弊 */
const MIN_DURATION_MS: Record<MinesweeperDifficulty, number> = {
  easy: 1000,
  medium: 8000,
  hard: 20000
};

const sessions = new Map<string, GameSession>();

// 每 10 分钟自动清理超过 1 小时未使用的过期会话，避免内存堆积
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (now - session.startTime > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}, 10 * 60 * 1000);
cleanupTimer.unref();

/**
 * 创建新的扫雷游戏一次性会话
 */
export function startMinesweeperSession(difficulty: MinesweeperDifficulty): {
  sessionId: string;
  difficulty: MinesweeperDifficulty;
  startedAt: number;
} {
  // 防止极端并发下 Map 无限制膨胀
  if (sessions.size > 5000) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey) sessions.delete(oldestKey);
  }

  const sessionId = crypto.randomBytes(16).toString('hex');
  const startTime = Date.now();
  sessions.set(sessionId, { difficulty, startTime });

  return { sessionId, difficulty, startedAt: startTime };
}

/**
 * 校验并消费一次性会话，返回服务端权威计算的 difficulty 与 durationMs
 */
export function consumeAndValidateSession(sessionId: string): {
  difficulty: MinesweeperDifficulty;
  durationMs: number;
} {
  const session = sessions.get(sessionId);
  if (!session) {
    throw new Error('游戏会话不存在、已过期或已提交过成绩');
  }

  // 无论校验是否通过均立即销毁，确保每个 sessionId 只能使用一次
  sessions.delete(sessionId);

  const durationMs = Date.now() - session.startTime;
  if (durationMs > SESSION_TTL_MS) {
    throw new Error('游戏会话已超过 1 小时有效期');
  }

  const minAllowed = MIN_DURATION_MS[session.difficulty];
  if (durationMs < minAllowed) {
    throw new Error(
      `成绩校验未通过：${session.difficulty} 难度耗时 (${durationMs}ms) 低于合理阈值 (${minAllowed}ms)`
    );
  }

  return {
    difficulty: session.difficulty,
    durationMs
  };
}
