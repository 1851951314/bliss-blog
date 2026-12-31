<!--
  暴风影音播放器（StormPlayerApp.vue）
  复古深黑 + 幽蓝科技边框设计：
   - 从后端 GET /api/videos 读取精选怀旧视频片单（Bilibili / YouTube / 直链）
   - 自动解析 B站 BV 号与 YouTube ID 并生成安全嵌入式播放器
   - 支持临时粘贴任意 B站 BV 号/链接或 YouTube 链接直接播映，右侧片单支持折叠
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, type VideoItem } from '@/utils/api';

const videos = ref<VideoItem[]>([]);
const currentIndex = ref(0);
const showList = ref(true);
const customInput = ref('');
const customVideo = ref<VideoItem | null>(null);
const loading = ref(false);
const errorMsg = ref('');

const currentVideo = computed<VideoItem | null>(() => {
  if (customVideo.value) return customVideo.value;
  return videos.value[currentIndex.value] || null;
});

/** 提取 B站 BV 号 */
function extractBvid(raw: string): string | null {
  const m = raw.match(/BV[0-9A-Za-z]{8,14}/);
  return m ? m[0] : null;
}

/** 提取 YouTube 视频 ID */
function extractYouTubeId(raw: string): string | null {
  const patterns = [
    /[?&]v=([0-9A-Za-z_-]{11})/,
    /youtu\.be\/([0-9A-Za-z_-]{11})/,
    /youtube(?:-nocookie)?\.com\/embed\/([0-9A-Za-z_-]{11})/
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m) return m[1];
  }
  return null;
}

/** 计算安全的 iframe 嵌入地址 */
const embedUrl = computed<string>(() => {
  const v = currentVideo.value;
  if (!v) return '';

  if (v.source_type === 'bilibili' || /bilibili\.com|^BV/i.test(v.video_url)) {
    const bvid = extractBvid(v.video_url);
    if (bvid) {
      return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&page=1&high_quality=1&danmaku=0&autoplay=0`;
    }
  }

  if (v.source_type === 'youtube' || /youtu\.?be/i.test(v.video_url)) {
    const vid = extractYouTubeId(v.video_url);
    if (vid) {
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?rel=0`;
    }
  }

  return v.video_url;
});

const externalUrl = computed(() => {
  const v = currentVideo.value;
  if (!v) return '';
  if (/^BV[0-9A-Za-z]+$/.test(v.video_url.trim())) {
    return `https://www.bilibili.com/video/${v.video_url.trim()}`;
  }
  return v.video_url;
});

function selectVideo(idx: number): void {
  customVideo.value = null;
  currentIndex.value = idx;
}

function prevVideo(): void {
  if (videos.value.length === 0) return;
  customVideo.value = null;
  currentIndex.value = (currentIndex.value - 1 + videos.value.length) % videos.value.length;
}

function nextVideo(): void {
  if (videos.value.length === 0) return;
  customVideo.value = null;
  currentIndex.value = (currentIndex.value + 1) % videos.value.length;
}

function playCustom(): void {
  const raw = customInput.value.trim();
  if (!raw) return;
  const bvid = extractBvid(raw);
  const ytId = extractYouTubeId(raw);
  if (bvid) {
    customVideo.value = {
      id: -1,
      title: `自定义 B站视频 (${bvid})`,
      source_type: 'bilibili',
      video_url: `https://www.bilibili.com/video/${bvid}`,
      description: '临时粘贴播放',
      sort_order: 0
    };
    errorMsg.value = '';
  } else if (ytId) {
    customVideo.value = {
      id: -2,
      title: `自定义 YouTube 视频`,
      source_type: 'youtube',
      video_url: `https://www.youtube.com/watch?v=${ytId}`,
      description: '临时粘贴播放',
      sort_order: 0
    };
    errorMsg.value = '';
  } else {
    errorMsg.value = '请输入有效的 B站 BV 号/链接或 YouTube 视频链接';
  }
}

async function loadVideos(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await api.getVideos();
    videos.value = res.items;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载片单失败';
  } finally {
    loading.value = false;
  }
}

onMounted(() => void loadVideos());
</script>

<template>
  <div class="storm-root">
    <!-- 顶部品牌栏 -->
    <header class="storm-header">
      <div class="storm-brand">
        <span class="storm-dot" />
        <strong>暴风影音 · Storm Player</strong>
        <span class="storm-ver">怀旧影院版</span>
      </div>
      <div class="storm-header-ops">
        <a
          v-if="externalUrl"
          :href="externalUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="storm-ext-link"
        >
          原站打开 ↗
        </a>
        <button type="button" class="storm-mini-btn" @click="showList = !showList">
          {{ showList ? '隐藏片单' : '显示片单' }}
        </button>
      </div>
    </header>

    <!-- 主体：左影院 + 右可折叠片单 -->
    <div class="storm-main">
      <section class="storm-stage">
        <div v-if="loading" class="storm-empty">正在载入片单...</div>
        <div v-else-if="!currentVideo" class="storm-empty">暂无可播放视频，请在后台添加。</div>
        <iframe
          v-else
          :key="embedUrl"
          :src="embedUrl"
          class="storm-iframe"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen
          referrerpolicy="no-referrer-when-downgrade"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        />

        <!-- 当前播放信息 -->
        <div v-if="currentVideo" class="storm-now-playing">
          <div class="np-title">
            <span class="src-badge" :class="currentVideo.source_type">
              {{ currentVideo.source_type === 'bilibili' ? 'B站' : currentVideo.source_type === 'youtube' ? 'YT' : 'URL' }}
            </span>
            <strong>{{ currentVideo.title }}</strong>
          </div>
          <div v-if="currentVideo.description" class="np-desc">{{ currentVideo.description }}</div>
        </div>
      </section>

      <!-- 右侧精选片单 -->
      <aside v-if="showList" class="storm-playlist">
        <div class="pl-head">精选片单 ({{ videos.length }})</div>
        <div class="pl-items">
          <button
            v-for="(v, idx) in videos"
            :key="v.id"
            type="button"
            class="pl-item"
            :class="{ active: !customVideo && idx === currentIndex }"
            @click="selectVideo(idx)"
          >
            <div class="pl-item-top">
              <span class="src-badge" :class="v.source_type">
                {{ v.source_type === 'bilibili' ? 'B站' : v.source_type === 'youtube' ? 'YT' : 'URL' }}
              </span>
              <span class="pl-item-title">{{ v.title }}</span>
            </div>
          </button>
        </div>
      </aside>
    </div>

    <!-- 底部控制条 + 临时粘贴地址播映 -->
    <footer class="storm-footer">
      <div class="storm-btns">
        <button type="button" class="storm-mini-btn" @click="prevVideo">⏮ 上一集</button>
        <button type="button" class="storm-mini-btn" @click="nextVideo">下一集 ⏭</button>
      </div>

      <form class="storm-open-form" @submit.prevent="playCustom">
        <input
          v-model="customInput"
          type="text"
          placeholder="输入 B站 BV号/链接 或 YouTube 链接直接播..."
          class="storm-url-input"
        />
        <button type="submit" class="storm-mini-btn primary">播映</button>
      </form>
      <span v-if="errorMsg" class="storm-err">{{ errorMsg }}</span>
    </footer>
  </div>
</template>

<style scoped>
.storm-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #141923;
  color: #e2e8f0;
  font-size: 12px;
}

.storm-header {
  padding: 6px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(180deg, #273245 0%, #171e2b 100%);
  border-bottom: 1px solid #0b4fa3;
}

.storm-brand {
  display: flex;
  align-items: center;
  gap: 6px;
}

.storm-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #38bdf8;
  box-shadow: 0 0 6px #38bdf8;
}

.storm-ver {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
}

.storm-header-ops {
  display: flex;
  align-items: center;
  gap: 8px;
}

.storm-ext-link {
  color: #7dd3fc;
  text-decoration: none;
  font-size: 11px;
}
.storm-ext-link:hover { text-decoration: underline; }

.storm-main {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.storm-stage {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: #000000;
}

.storm-iframe {
  flex: 1;
  width: 100%;
  min-height: 220px;
  border: none;
  background: #000;
}

.storm-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
}

.storm-now-playing {
  padding: 7px 10px;
  background: #101622;
  border-top: 1px solid #1e293b;
}

.np-title {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #f8fafc;
}

.np-desc {
  margin-top: 2px;
  font-size: 11px;
  color: #94a3b8;
}

.storm-playlist {
  width: 220px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #19202e;
  border-left: 1px solid #2b384f;
}

.pl-head {
  padding: 7px 10px;
  font-weight: 700;
  font-size: 11px;
  color: #93c5fd;
  border-bottom: 1px solid #2b384f;
}

.pl-items {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pl-item {
  all: unset;
  box-sizing: border-box;
  width: 100%;
  padding: 7px 8px;
  border-radius: 4px;
  border: 1px solid transparent;
  background: rgba(255, 255, 255, 0.03);
  color: #cbd5e1;
  cursor: pointer;
  text-align: left;
}

.pl-item:hover {
  background: rgba(56, 189, 248, 0.14);
}

.pl-item.active {
  background: rgba(14, 116, 144, 0.35);
  border-color: #38bdf8;
  color: #fff;
}

.pl-item-top {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  line-height: 1.4;
}

.pl-item-title {
  font-size: 12px;
}

.src-badge {
  flex-shrink: 0;
  padding: 0 4px;
  border-radius: 2px;
  font-size: 10px;
  font-weight: 700;
  background: #fb7299;
  color: #fff;
}
.src-badge.youtube { background: #dc2626; }
.src-badge.url { background: #2563eb; }

.storm-footer {
  padding: 7px 10px;
  background: #1b2434;
  border-top: 1px solid #2b384f;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.storm-btns {
  display: flex;
  gap: 5px;
}

.storm-open-form {
  flex: 1;
  min-width: 180px;
  display: flex;
  gap: 5px;
}

.storm-url-input {
  flex: 1;
  min-width: 0;
  padding: 4px 8px;
  border-radius: 3px;
  border: 1px solid #3c4e6b;
  background: #0f1520;
  color: #f1f5f9;
  box-shadow: none;
  height: auto;
  font-size: 12px;
}

.storm-mini-btn {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  padding: 4px 9px;
  border-radius: 3px;
  border: 1px solid #415575;
  background: #283449;
  color: #e2e8f0;
  font-size: 11px;
  white-space: nowrap;
}
.storm-mini-btn:hover { background: #33435e; }
.storm-mini-btn.primary {
  background: #0284c7;
  border-color: #38bdf8;
  color: #fff;
  font-weight: 700;
}

.storm-err {
  color: #fca5a5;
  font-size: 11px;
}

@media (max-width: 767px) {
  .storm-main { flex-direction: column; }
  .storm-playlist { width: 100%; max-height: 160px; border-left: none; border-top: 1px solid #2b384f; }
}
</style>
