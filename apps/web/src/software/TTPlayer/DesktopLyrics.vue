<!--
  千千静听桌面悬浮滚动歌词条
  固定位于任务栏上方，使用 pointer-events: none 确保点击完全穿透桌面与底层窗口。
-->
<script setup lang="ts">
import { usePlayerStore } from './playerStore';

const playerStore = usePlayerStore();
</script>

<template>
  <div
    v-if="playerStore.showDesktopLyrics && playerStore.currentTrack && (playerStore.isPlaying || playerStore.currentTime > 0)"
    class="desktop-lyrics-bar"
    aria-hidden="true"
  >
    <div class="lyric-current">♪ {{ playerStore.currentLyricText }}</div>
    <div v-if="playerStore.nextLyricText" class="lyric-next">{{ playerStore.nextLyricText }}</div>
  </div>
</template>

<style scoped>
.desktop-lyrics-bar {
  position: fixed;
  left: 50%;
  bottom: calc(var(--xp-taskbar-h) + 14px);
  transform: translateX(-50%);
  max-width: min(760px, 92vw);
  padding: 6px 20px;
  z-index: 8800;
  pointer-events: none;
  text-align: center;
  border-radius: 10px;
  background: rgba(12, 34, 68, 0.42);
  backdrop-filter: blur(2px);
}

.lyric-current {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.5px;
  background: linear-gradient(180deg, #e7ff96 0%, #7cff47 60%, #1dbf4a 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.92));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.lyric-next {
  margin-top: 2px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 767px) {
  .lyric-current {
    font-size: 15px;
  }
  .lyric-next {
    font-size: 11px;
  }
}
</style>
