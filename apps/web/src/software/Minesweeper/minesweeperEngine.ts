/**
 * 扫雷核心游戏引擎（纯逻辑，零 UI 依赖）
 * 支持：
 *  - 初级（9x9 / 10雷）、中级（16x16 / 40雷）、高级（30x16 / 99雷）
 *  - 首击保底不踩雷（首次揭开时才布雷，且排除首击格子）
 *  - 空白区 BFS 自动展开
 *  - 右键循环：未开 -> 插旗 -> 问号 -> 未开
 *  - 左右键同按或中键 Chord 快速探测周围格
 */
import type { MinesweeperDifficulty } from '@/utils/api';

export interface DifficultyConfig {
  label: string;
  cols: number;
  rows: number;
  mines: number;
}

export const DIFFICULTY_CONFIGS: Record<MinesweeperDifficulty, DifficultyConfig> = {
  easy: { label: '初级 (9×9)', cols: 9, rows: 9, mines: 10 },
  medium: { label: '中级 (16×16)', cols: 16, rows: 16, mines: 40 },
  hard: { label: '高级 (30×16)', cols: 30, rows: 16, mines: 99 }
};

export type CellMark = 'none' | 'flag' | 'question';

export interface CellState {
  row: number;
  col: number;
  isMine: boolean;
  revealed: boolean;
  exploded: boolean;
  mark: CellMark;
  adjacent: number;
}

export function createEmptyBoard(difficulty: MinesweeperDifficulty): CellState[][] {
  const { rows, cols } = DIFFICULTY_CONFIGS[difficulty];
  const board: CellState[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: CellState[] = [];
    for (let c = 0; c < cols; c++) {
      row.push({
        row: r,
        col: c,
        isMine: false,
        revealed: false,
        exploded: false,
        mark: 'none',
        adjacent: 0
      });
    }
    board.push(row);
  }
  return board;
}

export function getNeighbors(
  board: CellState[][],
  row: number,
  col: number
): CellState[] {
  const res: CellState[] = [];
  const rows = board.length;
  const cols = board[0].length;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        res.push(board[nr][nc]);
      }
    }
  }
  return res;
}

/**
 * 在首次点击之后布雷，严格保证首击格不会是地雷
 */
export function plantMines(
  board: CellState[][],
  difficulty: MinesweeperDifficulty,
  safeRow: number,
  safeCol: number
): void {
  const { rows, cols, mines } = DIFFICULTY_CONFIGS[difficulty];
  const candidates: Array<[number, number]> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === safeRow && c === safeCol) continue;
      candidates.push([r, c]);
    }
  }

  // Fisher-Yates 洗牌随机选雷
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (let k = 0; k < Math.min(mines, candidates.length); k++) {
    const [r, c] = candidates[k];
    board[r][c].isMine = true;
  }

  // 预计算每个非雷格周围地雷数
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!board[r][c].isMine) {
        board[r][c].adjacent = getNeighbors(board, r, c).filter((n) => n.isMine).length;
      }
    }
  }
}

/**
 * 揭开指定格子（含 BFS 自动展开 0 雷空白区）
 * @returns 'mine' | 'ok'
 */
export function revealCellBfs(
  board: CellState[][],
  startRow: number,
  startCol: number
): 'mine' | 'ok' {
  const target = board[startRow]?.[startCol];
  if (!target || target.revealed || target.mark === 'flag') return 'ok';

  if (target.isMine) {
    target.revealed = true;
    target.exploded = true;
    return 'mine';
  }

  const queue: CellState[] = [target];
  target.revealed = true;

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.adjacent === 0) {
      for (const n of getNeighbors(board, cur.row, cur.col)) {
        if (!n.revealed && !n.isMine && n.mark !== 'flag') {
          n.revealed = true;
          queue.push(n);
        }
      }
    }
  }
  return 'ok';
}

/**
 * Chord 快捷探测：当已揭开数字格周围旗子数等于数字时，一次揭开周围所有未插旗格
 */
export function chordReveal(
  board: CellState[][],
  row: number,
  col: number
): 'mine' | 'ok' {
  const cell = board[row]?.[col];
  if (!cell || !cell.revealed || cell.adjacent <= 0) return 'ok';
  const neighbors = getNeighbors(board, row, col);
  const flaggedCount = neighbors.filter((n) => n.mark === 'flag').length;
  if (flaggedCount !== cell.adjacent) return 'ok';

  for (const n of neighbors) {
    if (!n.revealed && n.mark !== 'flag') {
      const result = revealCellBfs(board, n.row, n.col);
      if (result === 'mine') return 'mine';
    }
  }
  return 'ok';
}

/** 失败时亮出全部地雷 */
export function revealAllMines(board: CellState[][]): void {
  for (const row of board) {
    for (const cell of row) {
      if (cell.isMine) cell.revealed = true;
    }
  }
}

/** 检查是否已揭开全部安全格（胜利判定） */
export function checkWin(board: CellState[][], difficulty: MinesweeperDifficulty): boolean {
  const { rows, cols, mines } = DIFFICULTY_CONFIGS[difficulty];
  let revealedSafe = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell.revealed && !cell.isMine) revealedSafe += 1;
    }
  }
  return revealedSafe === rows * cols - mines;
}
