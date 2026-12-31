<!--
  XP Web OS 图标组件（已替换为真实原版 Windows XP / 千千静听 / 瑞星小狮子 PNG 素材）
  全部资源均保存在本地 apps/web/src/assets/icons/，零外部图床依赖。
  注：xp-logo、rss 与 8 款 MSN 访客头像保留轻量内联 SVG 渲染。
-->
<script setup lang="ts">
import { computed } from 'vue';
import adminIcon from '@/assets/icons/admin.png';
import cmdIcon from '@/assets/icons/cmd.png';
import displayIcon from '@/assets/icons/display.png';
import explorerIcon from '@/assets/icons/explorer.png';
import folderIcon from '@/assets/icons/folder.png';
import ie6Icon from '@/assets/icons/ie6.png';
import lionIcon from '@/assets/icons/lion.png';
import lockIcon from '@/assets/icons/lock.png';
import minesweeperIcon from '@/assets/icons/minesweeper.png';
import msnIcon from '@/assets/icons/msn.png';
import mycomputerIcon from '@/assets/icons/mycomputer.png';
import paintIcon from '@/assets/icons/paint.png';
import postIcon from '@/assets/icons/post.png';
import recyclebinIcon from '@/assets/icons/recyclebin.png';
import shutdownIcon from '@/assets/icons/shutdown.png';
import soundOnIcon from '@/assets/icons/sound-on.png';
import stormplayerIcon from '@/assets/icons/stormplayer.png';
import ttplayerIcon from '@/assets/icons/ttplayer.png';
import userIcon from '@/assets/icons/user.png';
import writerIcon from '@/assets/icons/writer.png';

const props = defineProps<{
  /** 图标名称或 MSN 头像 ID */
  name: string;
  /** 尺寸（px） */
  size?: number;
}>();

/** 真实原版 PNG 图标映射表 */
const REAL_ICON_MAP: Record<string, string> = {
  mycomputer: mycomputerIcon,
  explorer: explorerIcon,
  folder: folderIcon,
  writer: writerIcon,
  post: postIcon,
  ie6: ie6Icon,
  ttplayer: ttplayerIcon,
  minesweeper: minesweeperIcon,
  msn: msnIcon,
  paint: paintIcon,
  recyclebin: recyclebinIcon,
  admin: adminIcon,
  cmd: cmdIcon,
  display: displayIcon,
  shutdown: shutdownIcon,
  stormplayer: stormplayerIcon,
  'sound-on': soundOnIcon,
  lock: lockIcon,
  user: userIcon,
  lion: lionIcon
};

/** 原版低分辨率位图（如 16x16 扫雷图标）使用 pixelated 渲染保持锐利 */
const PIXELATED_ICONS = new Set(['minesweeper', 'sound-on']);

const realSrc = computed(() => REAL_ICON_MAP[props.name] || '');
const iconSize = computed(() => props.size || 32);
const isPixelated = computed(() => PIXELATED_ICONS.has(props.name));
</script>

<template>
  <!-- 静音图标：在原版 XP 扬声器 PNG 上叠加红色禁止斜线 -->
  <span
    v-if="name === 'sound-off'"
    class="xp-img-icon-wrap"
    :style="{ width: `${iconSize}px`, height: `${iconSize}px` }"
    aria-hidden="true"
  >
    <img
      :src="soundOnIcon"
      alt=""
      draggable="false"
      class="xp-img-icon pixelated muted-img"
      :width="iconSize"
      :height="iconSize"
    />
    <svg class="xp-mute-slash" :width="iconSize" :height="iconSize" viewBox="0 0 16 16" fill="none">
      <line x1="2" y1="2" x2="14" y2="14" stroke="#e53935" stroke-width="2.1" stroke-linecap="round" />
    </svg>
  </span>

  <!-- 真实原版 Windows XP / 千千静听 / 瑞星小狮子 PNG 图标 -->
  <img
    v-else-if="realSrc"
    :src="realSrc"
    alt=""
    draggable="false"
    class="xp-img-icon"
    :class="{ pixelated: isPixelated }"
    :style="{ width: `${iconSize}px`, height: `${iconSize}px` }"
    aria-hidden="true"
  />

  <!-- 内联 SVG：XP 旗帜徽标、RSS 图标与 8 款 MSN 复古访客头像 -->
  <svg
    v-else
    class="xp-svg-icon"
    :width="iconSize"
    :height="iconSize"
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- XP 四色飘动旗帜 -->
    <template v-if="name === 'xp-logo'">
      <path d="M4 8.5c4.2-2.8 8-2.2 11.4 0.3L13.8 17c-3.4-2.5-7.2-3.1-11.4-0.3z" fill="#f1511b" />
      <path d="M17.2 9.4c3.4 2.5 7.2 2.9 11.4 0.2L27 17.8c-4.2 2.7-8 2.3-11.4-0.2z" fill="#80cc28" />
      <path d="M2.1 18.6c4.2-2.8 8-2.2 11.4 0.3l-1.6 8.2c-3.4-2.5-7.2-3.1-11.4-0.3z" fill="#00adef" />
      <path d="M15.3 19.5c3.4 2.5 7.2 2.9 11.4 0.2l-1.6 8.2c-4.2 2.7-8 2.3-11.4-0.2z" fill="#fbbc09" />
    </template>

    <!-- RSS 订阅 -->
    <template v-else-if="name === 'rss'">
      <rect x="4" y="4" width="24" height="24" rx="5" fill="#f27a1a" stroke="#a64b00" stroke-width="1.2" />
      <circle cx="10" cy="22" r="2.6" fill="#ffffff" />
      <path d="M8.5 15.5a8 8 0 0 1 8 8" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" />
      <path d="M8.5 9.5a14 14 0 0 1 14 14" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" />
    </template>

    <!-- === 8 款内置 MSN 复古访客头像 === -->
    <template v-else-if="name === 'msn-blue'">
      <rect width="32" height="32" rx="6" fill="#d8ecff" />
      <circle cx="16" cy="12" r="5.5" fill="#2c8df2" />
      <path d="M6 29c0-6 4.4-10 10-10s10 4 10 10z" fill="#1b6fd1" />
    </template>
    <template v-else-if="name === 'msn-green'">
      <rect width="32" height="32" rx="6" fill="#dff7d9" />
      <circle cx="16" cy="12" r="5.5" fill="#46bd37" />
      <path d="M6 29c0-6 4.4-10 10-10s10 4 10 10z" fill="#2b9420" />
    </template>
    <template v-else-if="name === 'msn-cat'">
      <rect width="32" height="32" rx="6" fill="#fff0d9" />
      <path d="M8 14L6 6l7 4h6l7-4-2 8c0 6-3.5 11-8 11s-8-5-8-11z" fill="#f3a652" stroke="#8a5219" stroke-width="1.2" />
      <circle cx="12.5" cy="16" r="1.4" fill="#3b230b" />
      <circle cx="19.5" cy="16" r="1.4" fill="#3b230b" />
      <path d="M14.8 19h2.4l-1.2 1.6z" fill="#d96b6b" />
    </template>
    <template v-else-if="name === 'msn-dog'">
      <rect width="32" height="32" rx="6" fill="#e8e2d5" />
      <ellipse cx="8" cy="16" rx="3.5" ry="7" fill="#7d5636" />
      <ellipse cx="24" cy="16" rx="3.5" ry="7" fill="#7d5636" />
      <circle cx="16" cy="16" r="8.5" fill="#b8895e" />
      <circle cx="13" cy="14.5" r="1.3" fill="#2e1b0a" />
      <circle cx="19" cy="14.5" r="1.3" fill="#2e1b0a" />
      <ellipse cx="16" cy="19" rx="2.6" ry="1.8" fill="#3a2310" />
    </template>
    <template v-else-if="name === 'msn-duck'">
      <rect width="32" height="32" rx="6" fill="#d2f1ff" />
      <circle cx="16" cy="16" r="9.5" fill="#ffd93d" stroke="#b58d00" stroke-width="1" />
      <circle cx="12.5" cy="13.5" r="1.5" fill="#222" />
      <circle cx="19.5" cy="13.5" r="1.5" fill="#222" />
      <ellipse cx="16" cy="19" rx="5.2" ry="2.6" fill="#ff7b00" />
    </template>
    <template v-else-if="name === 'msn-star'">
      <rect width="32" height="32" rx="6" fill="#23376d" />
      <path d="M16 4l3.5 7.4L27.5 12.5l-5.8 5.6 1.4 8L16 22.3 8.9 26l1.4-8L4.5 12.5l8-1.1z" fill="#ffd447" stroke="#d99400" stroke-width="1" />
    </template>
    <template v-else-if="name === 'msn-coffee'">
      <rect width="32" height="32" rx="6" fill="#f3e5d8" />
      <rect x="7" y="13" width="15" height="12" rx="2.5" fill="#ffffff" stroke="#6f4e37" stroke-width="1.5" />
      <path d="M22 15.5h2.5a2.5 2.5 0 0 1 0 5H22" stroke="#6f4e37" stroke-width="1.8" fill="none" />
      <rect x="9" y="15" width="11" height="3" rx="1" fill="#8b5a2b" />
      <path d="M12 10c0-1.5 1-2 1-3M17 10c0-1.5 1-2 1-3" stroke="#9e7b63" stroke-width="1.5" stroke-linecap="round" />
    </template>
    <template v-else-if="name === 'msn-alien'">
      <rect width="32" height="32" rx="6" fill="#172a3a" />
      <path d="M16 5C9.5 5 6 10 6 15.5 6 22 11.5 27 16 27s10-5 10-11.5C26 10 22.5 5 16 5z" fill="#7be495" />
      <ellipse cx="12" cy="15.5" rx="2.8" ry="4" transform="rotate(-18 12 15.5)" fill="#10252b" />
      <ellipse cx="20" cy="15.5" rx="2.8" ry="4" transform="rotate(18 20 15.5)" fill="#10252b" />
      <path d="M13 22q3 1.8 6 0" stroke="#10252b" stroke-width="1.3" stroke-linecap="round" />
    </template>

    <!-- 默认兜底图标 -->
    <template v-else>
      <rect x="5" y="5" width="22" height="22" rx="3" fill="#4f93e6" stroke="#1c4b85" stroke-width="1.3" />
      <rect x="9" y="9" width="14" height="14" rx="1.5" fill="#d9ecff" />
    </template>
  </svg>
</template>

<style scoped>
.xp-img-icon {
  display: inline-block;
  flex-shrink: 0;
  object-fit: contain;
  vertical-align: middle;
  user-select: none;
  pointer-events: none;
}

.xp-img-icon.pixelated {
  image-rendering: pixelated;
}

.xp-img-icon.muted-img {
  opacity: 0.72;
}

.xp-img-icon-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  user-select: none;
  pointer-events: none;
}

.xp-mute-slash {
  position: absolute;
  inset: 0;
}

.xp-svg-icon {
  display: inline-block;
  flex-shrink: 0;
  vertical-align: middle;
  user-select: none;
  pointer-events: none;
}
</style>
