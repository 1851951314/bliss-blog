<!--
  我的电脑（MyComputerApp.vue）— 仿 XP「系统属性」对话框
  “常规”页：站长简介、技术栈与建站说明
  “性能”页：每 5 秒轮询 GET /api/system/stats，以复古绿色进度条展示服务器运行时间、CPU、内存与 Node 进程内存
-->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { api, type SystemStats } from '@/utils/api';

const activeTab = ref<'general' | 'performance'>('general');
const stats = ref<SystemStats | null>(null);
const loading = ref(false);
const errorMsg = ref('');

let pollTimer: number | null = null;

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} 天`);
  parts.push(`${hours} 小时`, `${mins} 分`, `${s} 秒`);
  return parts.join(' ');
}

async function fetchStats(): Promise<void> {
  loading.value = !stats.value;
  errorMsg.value = '';
  try {
    stats.value = await api.getSystemStats();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '探针数据获取失败';
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void fetchStats();
  // 每 5 秒轮询后端预采样内存快照
  pollTimer = window.setInterval(() => void fetchStats(), 5000);
});

onBeforeUnmount(() => {
  if (pollTimer !== null) window.clearInterval(pollTimer);
});
</script>

<template>
  <div class="mc-root">
    <!-- XP 属性页选项卡 -->
    <div class="mc-tabs" role="tablist">
      <button
        type="button"
        role="tab"
        :class="{ active: activeTab === 'general' }"
        @click="activeTab = 'general'"
      >
        常规
      </button>
      <button
        type="button"
        role="tab"
        :class="{ active: activeTab === 'performance' }"
        @click="activeTab = 'performance'"
      >
        性能 (实时探针)
      </button>
    </div>

    <div class="mc-panel">
      <!-- 常规选项卡 -->
      <div v-if="activeTab === 'general'" class="mc-general">
        <div class="mc-hero">
          <div class="mc-pc-badge">
            <XpIcon name="mycomputer" :size="64" />
            <XpIcon name="xp-logo" :size="26" />
          </div>
          <div class="mc-sys-info">
            <div class="info-heading">系统：</div>
            <div>XP Web OS (Retro Blog Edition)</div>
            <div>Version 2026 · Build Debian 13</div>

            <div class="info-heading">站长与技术栈：</div>
            <div>前端：Vue 3 + TypeScript + Pinia + xp.css</div>
            <div>后端：Node.js + Fastify + SQLite (WAL)</div>
            <div>实时：原生 SSE + Web Audio API</div>

            <div class="info-heading">建站理念：</div>
            <div>拒绝重型 Docker / MySQL / Redis / Socket.io</div>
            <div>图标、壁纸、小狮子动画与提示音 100% 本地自包含</div>
          </div>
        </div>
        <fieldset class="mc-about-box">
          <legend>关于我</legend>
          <p>
            你好！这是一台运行在浏览器里的小型复古电脑。希望在蓝天草地与熟悉的叮咚声中，为你带来一段轻松惬意的阅读与互动时光。
          </p>
        </fieldset>
      </div>

      <!-- 性能选项卡 -->
      <div v-else class="mc-perf">
        <div v-if="loading" class="mc-state">正在连接服务器探针...</div>
        <div v-else-if="errorMsg" class="mc-state err">{{ errorMsg }}</div>
        <template v-else-if="stats">
          <div class="mc-perf-row">
            <div class="mc-perf-label">
              <span>CPU 使用率 ({{ stats.cpuCores }} 核)</span>
              <strong>{{ stats.cpuUsagePercent.toFixed(1) }}%</strong>
            </div>
            <div class="xp-meter">
              <div class="xp-meter-fill" :style="{ width: `${Math.min(100, stats.cpuUsagePercent)}%` }" />
            </div>
          </div>

          <div class="mc-perf-row">
            <div class="mc-perf-label">
              <span>系统内存 ({{ formatBytes(stats.memory.usedBytes) }} / {{ formatBytes(stats.memory.totalBytes) }})</span>
              <strong>{{ stats.memory.usagePercent.toFixed(1) }}%</strong>
            </div>
            <div class="xp-meter">
              <div class="xp-meter-fill" :style="{ width: `${Math.min(100, stats.memory.usagePercent)}%` }" />
            </div>
          </div>

          <div class="mc-perf-row">
            <div class="mc-perf-label">
              <span>Node.js 进程常驻内存 (RSS，护栏 350 MB)</span>
              <strong>{{ formatBytes(stats.processMemory.rssBytes) }}</strong>
            </div>
            <div class="xp-meter">
              <div
                class="xp-meter-fill blue"
                :style="{ width: `${Math.min(100, (stats.processMemory.rssBytes / (350 * 1024 * 1024)) * 100)}%` }"
              />
            </div>
          </div>

          <fieldset class="mc-details">
            <legend>详细运行指标（每 5 秒自动刷新）</legend>
            <div class="mc-kv-grid">
              <span>主机系统：</span><span>{{ stats.platform }} {{ stats.release }} ({{ stats.arch }})</span>
              <span>主机名称：</span><span>{{ stats.hostname }}</span>
              <span>已运行时间：</span><span>{{ formatUptime(stats.uptimeSeconds) }}</span>
              <span>堆内存使用：</span><span>{{ formatBytes(stats.processMemory.heapUsedBytes) }} / {{ formatBytes(stats.processMemory.heapTotalBytes) }}</span>
              <span>系统负载：</span><span>{{ stats.loadAvg.join(' / ') }}</span>
              <span>当前在线：</span><span>{{ stats.onlineCount }} 人</span>
            </div>
          </fieldset>
        </template>
      </div>
    </div>

    <div class="mc-footer">
      <button type="button" @click="fetchStats">立即采样</button>
    </div>
  </div>
</template>

<style scoped>
.mc-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 10px 12px;
  background: #ece9d8;
}

.mc-tabs {
  display: flex;
  gap: 3px;
  position: relative;
  z-index: 2;
  margin-bottom: -1px;
}

.mc-tabs button {
  min-width: 0;
  padding: 5px 12px;
  border-radius: 4px 4px 0 0;
  border: 1px solid #919b9c;
  border-bottom: none;
  background: #e1decf;
  box-shadow: none;
  cursor: pointer;
}

.mc-tabs button.active {
  background: #fbfaf5;
  font-weight: 700;
  padding-bottom: 6px;
}

.mc-panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px;
  border: 1px solid #919b9c;
  background: #fbfaf5;
}

.mc-hero {
  display: flex;
  gap: 18px;
  align-items: flex-start;
}

.mc-pc-badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px;
}

.mc-sys-info {
  font-size: 12px;
  line-height: 1.65;
  color: #222;
}

.info-heading {
  font-weight: 700;
  margin-top: 8px;
  color: #0b4fa3;
}
.info-heading:first-child {
  margin-top: 0;
}

.mc-about-box {
  margin-top: 14px;
  padding: 8px 12px;
  font-size: 12px;
  line-height: 1.6;
}
.mc-about-box p {
  margin: 0;
}

.mc-perf {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mc-perf-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mc-perf-label {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
}

/* XP 复古绿色分段进度条 */
.xp-meter {
  height: 18px;
  padding: 2px;
  background: #fff;
  border: 1px inset #7f9db9;
  border-radius: 2px;
}

.xp-meter-fill {
  height: 100%;
  min-width: 2px;
  transition: width 0.35s ease;
  background: repeating-linear-gradient(
    90deg,
    #2bc438 0px,
    #2bc438 8px,
    #1b8f26 8px,
    #1b8f26 9px,
    transparent 9px,
    transparent 11px
  );
}

.xp-meter-fill.blue {
  background: repeating-linear-gradient(
    90deg,
    #3584e4 0px,
    #3584e4 8px,
    #1a5fb4 8px,
    #1a5fb4 9px,
    transparent 9px,
    transparent 11px
  );
}

.mc-details {
  padding: 10px 12px;
}

.mc-kv-grid {
  display: grid;
  grid-template-columns: 96px 1fr;
  row-gap: 6px;
  font-size: 12px;
}

.mc-state {
  padding: 24px;
  text-align: center;
  color: #555;
}
.mc-state.err {
  color: #b91c1c;
}

.mc-footer {
  margin-top: 8px;
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 767px) {
  .mc-hero {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
}
</style>
