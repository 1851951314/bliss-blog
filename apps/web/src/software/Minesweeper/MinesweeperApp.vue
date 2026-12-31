<!--
  扫雷完整复刻（MinesweeperApp.vue）
  包含：初/中/高三难度、首击保底无雷、BFS 展开、右键循环插旗/问号、
  左右键同按或中键 Chord、红色 LED 雷数与计时器、按住张嘴黄色小笑脸、
  通关破纪录提交弹窗、全站三难度 Top 20 英雄榜与防作弊 sessionId 对接。
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useWindowStore } from '@/os/windowStore';
import { api, type MinesweeperDifficulty, type MinesweeperScore } from '@/utils/api';
import { playExplosion, playWinFanfare } from '@/utils/sound';
import {
  checkWin,
  chordReveal,
  createEmptyBoard,
  DIFFICULTY_CONFIGS,
  plantMines,
  revealAllMines,
  revealCellBfs,
  type CellState
} from './minesweeperEngine';

const props = defineProps<{
  windowId: string;
}>();

const windowStore = useWindowStore();

const difficulty = ref<MinesweeperDifficulty>('easy');
const board = ref<CellState[][]>(createEmptyBoard('easy'));
const phase = ref<'idle' | 'playing' | 'won' | 'lost'>('idle');
const pressingBoard = ref(false);
const elapsedSeconds = ref(0);
const sessionId = ref<string | null>(null);
const localStartMs = ref(0);
const finalDurationMs = ref(0);

// 破纪录与英雄榜弹窗状态
const showRecordDialog = ref(false);
const nickname = ref(localStorage.getItem('xp-ms-nick') || '');
const submitMsg = ref('');
const submitError = ref('');
const submitting = ref(false);

const showLeaderboard = ref(false);
const boardTab = ref<MinesweeperDifficulty>('easy');
const leaderboards = ref<Record<MinesweeperDifficulty, MinesweeperScore[]>>({
  easy: [],
  medium: [],
  hard: []
});
const loadingScores = ref(false);

let timerHandle: number | null = null;
/** 跟踪当前按下的鼠标按键位掩码，支持左右键同按 Chord */
let pressedButtons = 0;

const mineConfig = computed(() => DIFFICULTY_CONFIGS[difficulty.value]);

const flagsUsed = computed(() => {
  let count = 0;
  for (const row of board.value) {
    for (const cell of row) {
      if (cell.mark === 'flag') count += 1;
    }
  }
  return count;
});

const remainingMinesLed = computed(() =>
  formatLed(Math.max(-99, Math.min(999, mineConfig.value.mines - flagsUsed.value)))
);

const timerLed = computed(() => formatLed(Math.min(999, elapsedSeconds.value)));

const smileyEmoji = computed(() => {
  if (phase.value === 'won') return '😎';
  if (phase.value === 'lost') return '😵';
  if (pressingBoard.value) return '😮';
  return '🙂';
});

function formatLed(num: number): string {
  if (num < 0) return '-' + String(Math.abs(num)).padStart(2, '0');
  return String(num).padStart(3, '0');
}

function stopTimer(): void {
  if (timerHandle !== null) {
    window.clearInterval(timerHandle);
    timerHandle = null;
  }
}

function startTimer(): void {
  stopTimer();
  localStartMs.value = Date.now();
  timerHandle = window.setInterval(() => {
    elapsedSeconds.value = Math.min(999, Math.floor((Date.now() - localStartMs.value) / 1000));
  }, 250);
}

function resetGame(diff: MinesweeperDifficulty = difficulty.value): void {
  stopTimer();
  difficulty.value = diff;
  board.value = createEmptyBoard(diff);
  phase.value = 'idle';
  elapsedSeconds.value = 0;
  sessionId.value = null;
  showRecordDialog.value = false;
  submitMsg.value = '';
  submitError.value = '';

  // 切换难度时自动贴合窗口尺寸（桌面端）
  if (!windowStore.isMobile) {
    const cfg = DIFFICULTY_CONFIGS[diff];
    const targetW = Math.max(300, cfg.cols * 24 + 44);
    const targetH = Math.max(370, cfg.rows * 24 + 148);
    windowStore.updateWindowBounds(props.windowId, {
      width: Math.min(targetW, window.innerWidth - 40),
      height: Math.min(targetH, window.innerHeight - 60)
    });
  }
}

async function beginFirstClick(row: number, col: number): Promise<void> {
  plantMines(board.value, difficulty.value, row, col);
  phase.value = 'playing';
  startTimer();
  try {
    const res = await api.startMinesweeper(difficulty.value);
    sessionId.value = res.sessionId;
  } catch {
    sessionId.value = null;
  }
}

function handleWin(): void {
  stopTimer();
  phase.value = 'won';
  finalDurationMs.value = Date.now() - localStartMs.value;
  // 胜利时自动把剩余地雷插满旗
  for (const row of board.value) {
    for (const cell of row) {
      if (cell.isMine && cell.mark !== 'flag') cell.mark = 'flag';
    }
  }
  playWinFanfare();
  showRecordDialog.value = true;
}

function handleLose(): void {
  stopTimer();
  phase.value = 'lost';
  revealAllMines(board.value);
  playExplosion();
}

async function onCellMouseDown(cell: CellState, e: MouseEvent): Promise<void> {
  if (phase.value === 'won' || phase.value === 'lost') return;
  pressedButtons = e.buttons;

  if (e.button === 0 || e.button === 1) {
    pressingBoard.value = true;
  }

  // 右键单独按下：循环 插旗 -> 问号 -> 无
  if (e.button === 2 && (e.buttons & 1) === 0) {
    if (!cell.revealed) {
      cell.mark = cell.mark === 'none' ? 'flag' : cell.mark === 'flag' ? 'question' : 'none';
    }
    return;
  }

  // 中键或左右键同时按下：Chord 探测周围
  if (e.button === 1 || (e.buttons & 3) === 3) {
    if (cell.revealed && cell.adjacent > 0) {
      const res = chordReveal(board.value, cell.row, cell.col);
      if (res === 'mine') {
        handleLose();
      } else if (checkWin(board.value, difficulty.value)) {
        handleWin();
      }
    }
  }
}

async function onCellMouseUp(cell: CellState, e: MouseEvent): Promise<void> {
  pressingBoard.value = false;
  if (phase.value === 'won' || phase.value === 'lost') return;

  // 若刚才进行了左右键同按 Chord，抬起时不重复触发单格点击
  const wasChord = (pressedButtons & 3) === 3 || e.button === 1;
  pressedButtons = e.buttons;
  if (wasChord || e.button !== 0) return;

  if (cell.revealed || cell.mark === 'flag') return;

  if (phase.value === 'idle') {
    await beginFirstClick(cell.row, cell.col);
  }

  const res = revealCellBfs(board.value, cell.row, cell.col);
  if (res === 'mine') {
    handleLose();
  } else if (checkWin(board.value, difficulty.value)) {
    handleWin();
  }
}

async function submitRecord(): Promise<void> {
  if (!nickname.value.trim()) {
    submitError.value = '请输入你的英雄榜昵称';
    return;
  }
  if (!sessionId.value) {
    submitError.value = '未能获取服务端防作弊会话，成绩仅本地展示';
    return;
  }

  submitting.value = true;
  submitError.value = '';
  try {
    localStorage.setItem('xp-ms-nick', nickname.value.trim());
    const res = await api.submitMinesweeperScore(sessionId.value, nickname.value.trim());
    sessionId.value = null;
    submitMsg.value = `提交成功！全站 ${DIFFICULTY_CONFIGS[difficulty.value].label} 第 ${res.rank} 名！`;
    await openLeaderboard(difficulty.value);
    showRecordDialog.value = false;
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : '成绩提交失败';
  } finally {
    submitting.value = false;
  }
}

async function openLeaderboard(tab: MinesweeperDifficulty = difficulty.value): Promise<void> {
  boardTab.value = tab;
  showLeaderboard.value = true;
  loadingScores.value = true;
  try {
    const res = await api.getMinesweeperScores();
    if (res.boards) leaderboards.value = res.boards;
  } catch {
    // 忽略短暂网络错误
  } finally {
    loadingScores.value = false;
  }
}

function numClass(n: number): string {
  return `ms-num-${n}`;
}

onBeforeUnmount(stopTimer);
</script>

<template>
  <div class="ms-root" @mouseup="pressingBoard = false" @mouseleave="pressingBoard = false">
    <!-- 顶部复古菜单 -->
    <div class="ms-menu">
      <button
        type="button"
        :class="{ active: difficulty === 'easy' }"
        @click="resetGame('easy')"
      >
        初级
      </button>
      <button
        type="button"
        :class="{ active: difficulty === 'medium' }"
        @click="resetGame('medium')"
      >
        中级
      </button>
      <button
        type="button"
        :class="{ active: difficulty === 'hard' }"
        @click="resetGame('hard')"
      >
        高级
      </button>
      <button type="button" @click="openLeaderboard()">英雄榜</button>
    </div>

    <!-- 经典立体扫雷主体 -->
    <div class="ms-frame-wrap">
      <div class="ms-frame">
        <!-- LED 计数与笑脸栏 -->
        <div class="ms-header">
          <div class="ms-led">{{ remainingMinesLed }}</div>
          <button type="button" class="ms-smiley" title="重新开始" @click="resetGame()">
            {{ smileyEmoji }}
          </button>
          <div class="ms-led">{{ timerLed }}</div>
        </div>

        <!-- 棋盘 -->
        <div class="ms-grid" @contextmenu.prevent>
          <div v-for="(row, rIdx) in board" :key="rIdx" class="ms-row">
            <button
              v-for="cell in row"
              :key="cell.col"
              type="button"
              class="ms-cell"
              :class="{
                revealed: cell.revealed,
                exploded: cell.exploded,
                flagged: !cell.revealed && cell.mark === 'flag'
              }"
              @mousedown="onCellMouseDown(cell, $event)"
              @mouseup="onCellMouseUp(cell, $event)"
            >
              <template v-if="!cell.revealed">
                <span v-if="cell.mark === 'flag'" class="ms-flag">🚩</span>
                <span v-else-if="cell.mark === 'question'" class="ms-q">?</span>
              </template>
              <template v-else-if="cell.isMine">
                <span>💣</span>
              </template>
              <template v-else-if="cell.adjacent > 0">
                <span :class="numClass(cell.adjacent)">{{ cell.adjacent }}</span>
              </template>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="ms-status">
      <span>{{
        phase === 'won'
          ? `通关！用时 ${(finalDurationMs / 1000).toFixed(2)}s`
          : phase === 'lost'
            ? '踩雷啦！点击笑脸重来'
            : '左键排雷 · 右键旗/问号 · 中键/双键 Chord'
      }}</span>
    </div>

    <!-- 通关破纪录对话框 -->
    <div v-if="showRecordDialog" class="ms-modal-backdrop">
      <div class="xp-window-shell ms-modal">
        <div class="xp-titlebar" style="cursor: default">
          <span class="xp-titlebar-text">🏆 恭喜通关！</span>
        </div>
        <div class="ms-modal-body">
          <p>
            你完成了 <strong>{{ mineConfig.label }}</strong>，本地用时
            <strong>{{ (finalDurationMs / 1000).toFixed(2) }} 秒</strong>！
          </p>
          <div class="field-row-stacked">
            <label>留下昵称登上全站英雄榜：</label>
            <input v-model="nickname" type="text" maxlength="24" placeholder="输入昵称..." />
          </div>
          <div v-if="submitError" class="ms-err">{{ submitError }}</div>
          <div class="ms-modal-actions">
            <button type="button" :disabled="submitting" @click="submitRecord">
              {{ submitting ? '提交中...' : '提交成绩' }}
            </button>
            <button type="button" @click="showRecordDialog = false">跳过</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 全站英雄榜弹窗 -->
    <div v-if="showLeaderboard" class="ms-modal-backdrop" @click.self="showLeaderboard = false">
      <div class="xp-window-shell ms-modal ms-board-modal">
        <div class="xp-titlebar" style="cursor: default">
          <span class="xp-titlebar-text">扫雷全站 Top 20 英雄榜</span>
          <button type="button" class="xp-ctrl-btn close" @click="showLeaderboard = false">×</button>
        </div>
        <div class="ms-modal-body">
          <div v-if="submitMsg" class="ms-ok">{{ submitMsg }}</div>
          <div class="ms-tabs">
            <button
              v-for="diff in (['easy', 'medium', 'hard'] as MinesweeperDifficulty[])"
              :key="diff"
              type="button"
              :class="{ active: boardTab === diff }"
              @click="boardTab = diff"
            >
              {{ DIFFICULTY_CONFIGS[diff].label }}
            </button>
          </div>
          <div class="ms-score-scroll">
            <div v-if="loadingScores" style="padding: 16px; text-align: center">加载中...</div>
            <table v-else class="ms-score-table">
              <thead>
                <tr>
                  <th>名次</th>
                  <th>昵称</th>
                  <th style="text-align: right">耗时</th>
                  <th>日期</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="leaderboards[boardTab].length === 0">
                  <td colspan="4" style="text-align: center; color: #666; padding: 14px">
                    暂无记录，快来抢占榜首！
                  </td>
                </tr>
                <tr v-for="(s, idx) in leaderboards[boardTab]" :key="s.id">
                  <td>#{{ idx + 1 }}</td>
                  <td>{{ s.nickname }}</td>
                  <td style="text-align: right; font-family: monospace">
                    {{ (s.duration_ms / 1000).toFixed(2) }}s
                  </td>
                  <td>{{ s.created_at.slice(0, 10) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="ms-modal-actions">
            <button type="button" @click="showLeaderboard = false">关闭</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ms-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #ece9d8;
  position: relative;
}

.ms-menu {
  padding: 4px 6px;
  display: flex;
  gap: 4px;
  border-bottom: 1px solid #c5c2b8;
}

.ms-menu button {
  min-width: 0;
  padding: 2px 9px;
}

.ms-menu button.active {
  background: #c8dcf9;
  font-weight: 700;
}

.ms-frame-wrap {
  flex: 1;
  min-height: 0;
  overflow: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
}

.ms-frame {
  padding: 8px;
  background: #c0c0c0;
  border-top: 3px solid #ffffff;
  border-left: 3px solid #ffffff;
  border-right: 3px solid #808080;
  border-bottom: 3px solid #808080;
}

.ms-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 8px;
  margin-bottom: 8px;
  border-top: 2px solid #808080;
  border-left: 2px solid #808080;
  border-right: 2px solid #ffffff;
  border-bottom: 2px solid #ffffff;
}

.ms-led {
  min-width: 52px;
  padding: 2px 5px;
  background: #120202;
  color: #ff2626;
  font-family: ui-monospace, 'Courier New', monospace;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 2px;
  text-align: right;
  border: 1px inset #555;
}

.ms-smiley {
  width: 32px;
  height: 32px;
  min-width: 0;
  padding: 0;
  font-size: 19px;
  line-height: 1;
  background: #c0c0c0;
  border-top: 2px solid #ffffff;
  border-left: 2px solid #ffffff;
  border-right: 2px solid #707070;
  border-bottom: 2px solid #707070;
  box-shadow: none;
  cursor: pointer;
}

.ms-smiley:active {
  border-top: 2px solid #707070;
  border-left: 2px solid #707070;
  border-right: 2px solid #ffffff;
  border-bottom: 2px solid #ffffff;
}

.ms-grid {
  border-top: 3px solid #808080;
  border-left: 3px solid #808080;
  border-right: 3px solid #ffffff;
  border-bottom: 3px solid #ffffff;
  user-select: none;
}

.ms-row {
  display: flex;
}

.ms-cell {
  width: 24px;
  height: 24px;
  min-width: 0;
  padding: 0;
  border-radius: 0;
  background: #c0c0c0;
  border-top: 2px solid #ffffff;
  border-left: 2px solid #ffffff;
  border-right: 2px solid #7b7b7b;
  border-bottom: 2px solid #7b7b7b;
  box-shadow: none;
  font-size: 13px;
  font-weight: 900;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.ms-cell.revealed {
  background: #d0d0d0;
  border: 1px solid #9a9a9a;
  cursor: default;
}

.ms-cell.exploded {
  background: #ff3b30;
}

.ms-flag, .ms-q { font-size: 12px; }
.ms-q { color: #111; }

.ms-num-1 { color: #0000ff; }
.ms-num-2 { color: #008000; }
.ms-num-3 { color: #ff0000; }
.ms-num-4 { color: #000080; }
.ms-num-5 { color: #800000; }
.ms-num-6 { color: #008080; }
.ms-num-7 { color: #000000; }
.ms-num-8 { color: #808080; }

.ms-status {
  padding: 3px 8px;
  font-size: 11px;
  color: #444;
  border-top: 1px solid #c5c2b8;
  text-align: center;
}

.ms-modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  z-index: 30;
}

.ms-modal {
  position: relative;
  width: 300px;
  max-width: 100%;
  min-height: 0;
}

.ms-board-modal {
  width: 380px;
}

.ms-modal-body {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ms-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.ms-tabs {
  display: flex;
  gap: 4px;
}

.ms-tabs button.active {
  background: #c8dcf9;
  font-weight: 700;
}

.ms-score-scroll {
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid #999;
  background: #fff;
}

.ms-score-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.ms-score-table th,
.ms-score-table td {
  padding: 5px 8px;
  border-bottom: 1px solid #eee;
  text-align: left;
}

.ms-err { color: #b91c1c; font-size: 12px; }
.ms-ok { padding: 6px 8px; background: #dcfce7; color: #166534; font-size: 12px; border-radius: 3px; }
</style>
