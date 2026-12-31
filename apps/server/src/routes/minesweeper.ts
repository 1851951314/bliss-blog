/**
 * 扫雷游戏会话防作弊与全站英雄榜路由模块
 */
import type { FastifyInstance } from 'fastify';
import { getDb } from '../db';
import { createRateLimiter } from '../middleware/rateLimit';
import {
  consumeAndValidateSession,
  startMinesweeperSession,
  type MinesweeperDifficulty
} from '../services/minesweeperService';

const VALID_DIFFICULTIES: ReadonlyArray<MinesweeperDifficulty> = ['easy', 'medium', 'hard'];

interface ScoreRow {
  id: number;
  nickname: string;
  difficulty: MinesweeperDifficulty;
  duration_ms: number;
  created_at: string;
}

export async function minesweeperRoutes(app: FastifyInstance): Promise<void> {
  const startLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    keyPrefix: 'ms-start'
  });
  const scoreLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 15,
    keyPrefix: 'ms-score'
  });

  /**
   * POST /api/minesweeper/start — 首击时申请一次性防作弊游戏会话
   */
  app.post('/api/minesweeper/start', { preHandler: startLimiter }, async (request, reply) => {
    const body = (request.body || {}) as { difficulty?: string };
    const difficulty = body.difficulty as MinesweeperDifficulty;
    if (!VALID_DIFFICULTIES.includes(difficulty)) {
      return reply.code(400).send({ error: '无效的扫雷难度参数' });
    }
    return startMinesweeperSession(difficulty);
  });

  /**
   * GET /api/minesweeper/scores — 获取全站英雄榜（支持按难度筛选，每个难度 Top 20）
   */
  app.get('/api/minesweeper/scores', async (request) => {
    const query = (request.query || {}) as { difficulty?: string };
    const db = getDb();

    if (query.difficulty && VALID_DIFFICULTIES.includes(query.difficulty as MinesweeperDifficulty)) {
      const items = db
        .prepare(
          `SELECT id, nickname, difficulty, duration_ms, created_at
           FROM minesweeper_scores
           WHERE difficulty = ?
           ORDER BY duration_ms ASC, id ASC
           LIMIT 20`
        )
        .all(query.difficulty) as ScoreRow[];
      return { items };
    }

    const grouped: Record<MinesweeperDifficulty, ScoreRow[]> = {
      easy: [],
      medium: [],
      hard: []
    };
    const stmt = db.prepare(
      `SELECT id, nickname, difficulty, duration_ms, created_at
       FROM minesweeper_scores
       WHERE difficulty = ?
       ORDER BY duration_ms ASC, id ASC
       LIMIT 20`
    );
    for (const diff of VALID_DIFFICULTIES) {
      grouped[diff] = stmt.all(diff) as ScoreRow[];
    }
    return { boards: grouped };
  });

  /**
   * POST /api/minesweeper/scores — 校验会话并写入英雄榜成绩
   */
  app.post('/api/minesweeper/scores', { preHandler: scoreLimiter }, async (request, reply) => {
    const body = (request.body || {}) as {
      sessionId?: string;
      nickname?: string;
    };

    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
    const nickname = typeof body.nickname === 'string' ? body.nickname.trim().slice(0, 24) : '';
    if (!sessionId) {
      return reply.code(400).send({ error: '缺少游戏会话 ID' });
    }
    if (!nickname) {
      return reply.code(400).send({ error: '请输入英雄榜昵称' });
    }

    let validated: { difficulty: MinesweeperDifficulty; durationMs: number };
    try {
      validated = consumeAndValidateSession(sessionId);
    } catch (err) {
      const message = err instanceof Error ? err.message : '成绩校验失败';
      return reply.code(400).send({ error: message });
    }

    const db = getDb();
    const createdAt = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO minesweeper_scores (nickname, difficulty, duration_ms, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(nickname, validated.difficulty, validated.durationMs, createdAt);

    // 计算该成绩在当前难度中的全站排名
    const rankRow = db
      .prepare(
        `SELECT COUNT(*) + 1 AS rank
         FROM minesweeper_scores
         WHERE difficulty = ? AND duration_ms < ?`
      )
      .get(validated.difficulty, validated.durationMs) as { rank: number };

    const item = db
      .prepare('SELECT id, nickname, difficulty, duration_ms, created_at FROM minesweeper_scores WHERE id = ?')
      .get(result.lastInsertRowid) as ScoreRow;

    return reply.code(201).send({ item, rank: rankRow.rank });
  });
}
