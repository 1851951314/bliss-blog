<!--
  千千静听（TTPlayerApp.vue）
  还原经典银蓝金属迷你面板：
   - Canvas 实时绘制经典绿色分段柱状跳动频谱 + 下落峰值点
   - 集成播控、进度条、音量、循环模式、桌面歌词开关、歌单列表
   - 支持直接拖拽本地 MP3 / OGG / WAV 文件到窗口播放（零服务器流量）
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { usePlayerStore } from './playerStore';

const playerStore = usePlayerStore();
const canvasRef = ref<HTMLCanvasElement | null>(null);
const dragOver = ref(false);

const progressPercent = computed(() => {
  if (!playerStore.duration || playerStore.duration <= 0) return 0;
  return Math.min(100, (playerStore.currentTime / playerStore.duration) * 100);
});

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function onSeekInput(e: Event): void {
  const val = Number((e.target as HTMLInputElement).value);
  if (playerStore.duration > 0) {
    playerStore.seek((val / 100) * playerStore.duration);
  }
}

function onVolumeInput(e: Event): void {
  const val = Number((e.target as HTMLInputElement).value);
  playerStore.setVolume(val);
}

function onDrop(e: DragEvent): void {
  dragOver.value = false;
  if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
    playerStore.addLocalFiles(e.dataTransfer.files);
  }
}

function onPickLocal(e: Event): void {
  const input = e.target as HTMLInputElement;
  if (input.files && input.files.length > 0) {
    playerStore.addLocalFiles(input.files);
    input.value = '';
  }
}

// === Canvas 经典绿色分段柱状频谱 + 下落峰值点 ===
const BAR_COUNT = 22;
const peaks = new Array<number>(BAR_COUNT).fill(0);
const spectrumBuf = new Uint8Array(64);
let rafId: number | null = null;

function drawSpectrum(): void {
  const canvas = canvasRef.value;
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#07140d';
      ctx.fillRect(0, 0, w, h);

      // 细微背景网格增强 LCD 复古质感
      ctx.fillStyle = 'rgba(0, 255, 110, 0.06)';
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1);
      }

      const hasAudio = playerStore.readSpectrum(spectrumBuf);
      const gap = 2;
      const barW = Math.floor((w - gap * (BAR_COUNT + 1)) / BAR_COUNT);
      const segH = 3;
      const segGap = 1;
      const maxSegs = Math.floor((h - 4) / (segH + segGap));

      for (let i = 0; i < BAR_COUNT; i++) {
        let level = 0;
        if (hasAudio) {
          // 采样低中高频区段并做适度视觉放大
          const binIdx = Math.min(spectrumBuf.length - 1, Math.floor((i / BAR_COUNT) * 32));
          level = spectrumBuf[binIdx] / 255;
        }
        const segs = Math.round(level * maxSegs);

        // 重力下落峰值点
        if (segs >= peaks[i]) {
          peaks[i] = segs;
        } else {
          peaks[i] = Math.max(0, peaks[i] - 0.18);
        }

        const x = gap + i * (barW + gap);
        for (let s = 0; s < segs; s++) {
          const y = h - 3 - s * (segH + segGap) - segH;
          if (s > maxSegs * 0.78) {
            ctx.fillStyle = '#ff574d';
          } else if (s > maxSegs * 0.56) {
            ctx.fillStyle = '#d4ff3b';
          } else {
            ctx.fillStyle = '#24e65a';
          }
          ctx.fillRect(x, y, barW, segH);
        }

        // 绘制下落白色/亮绿峰值帽
        const peakSeg = Math.round(peaks[i]);
        if (peakSeg > 0) {
          const py = h - 3 - (peakSeg - 1) * (segH + segGap) - segH;
          ctx.fillStyle = '#e7ffcf';
          ctx.fillRect(x, py, barW, 2);
        }
      }
    }
  }
  rafId = window.requestAnimationFrame(drawSpectrum);
}

onMounted(() => {
  void playerStore.loadPlaylist();
  rafId = window.requestAnimationFrame(drawSpectrum);
});

onBeforeUnmount(() => {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
});
</script>

<template>
  <div
    class="ttp-root"
    :class="{ 'drag-over': dragOver }"
    @dragover.prevent="dragOver = true"
    @dragleave="dragOver = false"
    @drop.prevent="onDrop"
  >
    <!-- 银蓝金属主面板 -->
    <div class="ttp-panel">
      <div class="ttp-brand">
        <span class="ttp-logo">♪ 千千静听</span>
        <span class="ttp-mode">{{ playerStore.loopMode === 'one' ? '单曲循环' : '列表循环' }}</span>
      </div>

      <!-- 黑色 LCD 屏：曲目信息 + 频谱 -->
      <div class="ttp-lcd">
        <div class="ttp-track-info">
          <div class="ttp-track-title">
            {{ playerStore.currentTrack ? playerStore.currentTrack.title : '暂无曲目' }}
          </div>
          <div class="ttp-track-sub">
            <span>{{ playerStore.currentTrack?.artist || '—' }}</span>
            <span class="ttp-time">
              {{ formatTime(playerStore.currentTime) }} / {{ formatTime(playerStore.duration) }}
            </span>
          </div>
        </div>
        <canvas ref="canvasRef" width="300" height="62" class="ttp-spectrum" />
      </div>

      <!-- 进度条 -->
      <input
        type="range"
        min="0"
        max="100"
        step="0.2"
        :value="progressPercent"
        class="ttp-slider"
        @input="onSeekInput"
      />

      <!-- 播放控制区 -->
      <div class="ttp-controls">
        <div class="ttp-btns">
          <button type="button" title="上一曲" @click="playerStore.prevTrack()">⏮</button>
          <button type="button" class="ttp-play-btn" :title="playerStore.isPlaying ? '暂停' : '播放'" @click="playerStore.togglePlay()">
            {{ playerStore.isPlaying ? '⏸' : '▶' }}
          </button>
          <button type="button" title="停止" @click="playerStore.stop()">⏹</button>
          <button type="button" title="下一曲" @click="playerStore.nextTrack()">⏭</button>
          <button type="button" :title="playerStore.loopMode === 'one' ? '切至列表循环' : '切至单曲循环'" @click="playerStore.toggleLoopMode()">
            {{ playerStore.loopMode === 'one' ? '🔂' : '🔁' }}
          </button>
        </div>

        <button
          type="button"
          class="ttp-lyric-btn"
          :class="{ active: playerStore.showDesktopLyrics }"
          @click="playerStore.toggleDesktopLyrics()"
        >
          词
        </button>
      </div>

      <!-- 音量与本地选歌 -->
      <div class="ttp-bottom-row">
        <div class="ttp-vol">
          <span>🔊</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.02"
            :value="playerStore.volume"
            @input="onVolumeInput"
          />
        </div>
        <label class="ttp-local-btn">
          本地音频
          <input type="file" accept="audio/*,.mp3,.ogg,.wav" multiple hidden @change="onPickLocal" />
        </label>
      </div>

      <div v-if="playerStore.errorMsg" class="ttp-error">{{ playerStore.errorMsg }}</div>
    </div>

    <!-- 同步歌词预览条 -->
    <div v-if="playerStore.currentTrack" class="ttp-lrc-preview">
      ♪ {{ playerStore.currentLyricText }}
    </div>

    <!-- 播放列表 -->
    <div class="ttp-playlist">
      <div class="ttp-playlist-head">
        <span>播放列表 ({{ playerStore.playlist.length }})</span>
        <span class="drop-hint">支持拖入 MP3/OGG/WAV</span>
      </div>
      <div class="ttp-playlist-items">
        <button
          v-for="(track, idx) in playerStore.playlist"
          :key="track.id"
          type="button"
          class="ttp-track-row"
          :class="{ active: idx === playerStore.currentIndex }"
          @click="playerStore.playTrackAt(idx)"
        >
          <span class="track-idx">{{ idx + 1 }}.</span>
          <span class="track-name">{{ track.title }}</span>
          <span class="track-artist">{{ track.isLocal ? '本地' : track.artist }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ttp-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: linear-gradient(180deg, #b6cbe2 0%, #86a3c7 100%);
  padding: 6px;
  gap: 6px;
}

.ttp-root.drag-over {
  outline: 2px dashed #0044cc;
  outline-offset: -3px;
}

.ttp-panel {
  padding: 8px;
  border-radius: 5px;
  border: 1px solid #49678c;
  background: linear-gradient(180deg, #eef4fb 0%, #bfd2e8 48%, #9cb6d4 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.75);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ttp-brand {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: #163b69;
  font-weight: 700;
}

.ttp-mode {
  padding: 1px 6px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.55);
  font-weight: 400;
}

.ttp-lcd {
  padding: 6px;
  border-radius: 4px;
  border: 1px solid #2b4432;
  background: #07140d;
  color: #7dff8b;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ttp-track-title {
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ttp-track-sub {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #3cc962;
}

.ttp-time {
  font-family: ui-monospace, Consolas, monospace;
}

.ttp-spectrum {
  width: 100%;
  height: 62px;
  display: block;
  border-radius: 2px;
}

.ttp-slider {
  width: 100%;
}

.ttp-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ttp-btns {
  display: flex;
  gap: 4px;
}

.ttp-btns button {
  min-width: 32px;
  padding: 3px 6px;
  font-size: 13px;
}

.ttp-play-btn {
  min-width: 40px !important;
  font-weight: 700;
}

.ttp-lyric-btn {
  min-width: 30px;
  padding: 3px 8px;
  font-weight: 700;
}

.ttp-lyric-btn.active {
  background: #2f80ed;
  color: #fff;
  border-color: #164b91;
}

.ttp-bottom-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ttp-vol {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
}

.ttp-vol input {
  width: 100%;
}

.ttp-local-btn {
  padding: 3px 8px;
  border: 1px solid #4e6c91;
  border-radius: 3px;
  background: linear-gradient(180deg, #fff 0%, #dce6f5 100%);
  color: #163b69;
  font-size: 11px;
  cursor: pointer;
  flex-shrink: 0;
}

.ttp-error {
  font-size: 11px;
  color: #a11a1a;
  background: #fde8e8;
  padding: 3px 6px;
  border-radius: 2px;
}

.ttp-lrc-preview {
  padding: 4px 8px;
  background: #0d2138;
  color: #93ff8e;
  border-radius: 3px;
  font-size: 12px;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ttp-playlist {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid #49678c;
  background: #0f1b2b;
  color: #c8e1ff;
  border-radius: 4px;
  overflow: hidden;
}

.ttp-playlist-head {
  padding: 4px 8px;
  background: #1b3252;
  display: flex;
  justify-content: space-between;
  font-size: 11px;
}

.drop-hint {
  color: #8bb4e8;
}

.ttp-playlist-items {
  flex: 1;
  overflow-y: auto;
}

.ttp-track-row {
  width: 100%;
  padding: 6px 8px;
  min-width: 0;
  border: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  background: transparent;
  box-shadow: none;
  color: #cbe2ff;
  display: flex;
  align-items: center;
  gap: 6px;
  text-align: left;
  cursor: pointer;
  font-size: 12px;
}

.ttp-track-row:hover {
  background: rgba(74, 144, 226, 0.25);
}

.ttp-track-row.active {
  background: #1f5cb8;
  color: #a6ff96;
  font-weight: 700;
}

.track-idx {
  width: 18px;
  opacity: 0.7;
  flex-shrink: 0;
}

.track-name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-artist {
  font-size: 11px;
  opacity: 0.75;
  flex-shrink: 0;
}
</style>
