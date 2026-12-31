<!--
  Windows XP 经典开机加载与 Welcome 欢迎屏组件（BootWelcome.vue）
  阶段 1（0.95s）：黑底 Windows XP 蓝条滚动加载画面
  阶段 2（0.95s）：经典深蓝顶底横条 + 中部浅蓝渐变「欢迎使用」画面
  点击任意处或按任意键可立即跳过。
-->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { useThemeStore } from '@/stores/themeStore';

const themeStore = useThemeStore();
const stage = ref<'boot' | 'welcome'>('boot');
let stageTimer: number | null = null;
let doneTimer: number | null = null;

function clearAll(): void {
  if (stageTimer) window.clearTimeout(stageTimer);
  if (doneTimer) window.clearTimeout(doneTimer);
}

function skipNow(): void {
  clearAll();
  themeStore.finishBoot(true);
}

function onKeyDown(): void {
  skipNow();
}

onMounted(() => {
  stageTimer = window.setTimeout(() => {
    stage.value = 'welcome';
  }, 950);
  doneTimer = window.setTimeout(() => {
    themeStore.finishBoot(true);
  }, 1900);
  window.addEventListener('keydown', onKeyDown);
});

onBeforeUnmount(() => {
  clearAll();
  window.removeEventListener('keydown', onKeyDown);
});
</script>

<template>
  <div class="boot-overlay" @click="skipNow">
    <!-- 阶段 1：黑底滚动蓝条启动画面 -->
    <div v-if="stage === 'boot'" class="boot-screen">
      <div class="boot-brand">
        <XpIcon name="xp-logo" :size="58" />
        <div class="boot-title">
          <div class="boot-ms">Microsoft</div>
          <div class="boot-win">Windows<span class="boot-xp">xp</span></div>
        </div>
      </div>
      <div class="boot-progress-track">
        <div class="boot-progress-bars">
          <span /><span /><span />
        </div>
      </div>
      <div class="boot-copy">XP Web OS · 点击任意处或按任意键跳过</div>
    </div>

    <!-- 阶段 2：经典蓝底 Welcome 欢迎界面 -->
    <div v-else class="welcome-screen">
      <div class="welcome-bar top" />
      <div class="welcome-center">
        <div class="welcome-text">欢迎使用</div>
        <div class="welcome-sub">Welcome to XP Web OS</div>
      </div>
      <div class="welcome-bar bottom" />
    </div>
  </div>
</template>

<style scoped>
.boot-overlay {
  position: fixed;
  inset: 0;
  z-index: 12000;
  cursor: pointer;
  user-select: none;
}

.boot-screen {
  width: 100%;
  height: 100%;
  background: #000000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 36px;
  color: #ffffff;
}

.boot-brand {
  display: flex;
  align-items: center;
  gap: 16px;
}

.boot-ms {
  font-size: 16px;
  letter-spacing: 0.5px;
  opacity: 0.9;
}

.boot-win {
  font-size: 46px;
  font-weight: 700;
  line-height: 1;
  font-family: 'Segoe UI', Tahoma, sans-serif;
}

.boot-xp {
  color: #ef6f2e;
  font-size: 28px;
  vertical-align: super;
  margin-left: 2px;
}

.boot-progress-track {
  width: 168px;
  height: 16px;
  padding: 2px;
  border: 2px solid #8a8a8a;
  border-radius: 4px;
  overflow: hidden;
  position: relative;
}

.boot-progress-bars {
  display: flex;
  gap: 3px;
  position: absolute;
  top: 2px;
  bottom: 2px;
  animation: xp-boot-slide 1.15s linear infinite;
}

.boot-progress-bars span {
  width: 11px;
  border-radius: 1px;
  background: linear-gradient(180deg, #87b5ff 0%, #2a6be8 50%, #87b5ff 100%);
}

.boot-copy {
  position: fixed;
  bottom: 24px;
  font-size: 12px;
  color: #777;
}

.welcome-screen {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.welcome-bar {
  height: 13vh;
  background: linear-gradient(180deg, #00309c 0%, #0d47b8 100%);
}

.welcome-bar.top {
  border-bottom: 2px solid #8db8f7;
}

.welcome-bar.bottom {
  border-top: 2px solid #f0953c;
}

.welcome-center {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  background: radial-gradient(circle at 28% 30%, #89b7ff 0%, #5a7edc 52%, #4768c7 100%);
}

.welcome-text {
  font-size: 56px;
  font-weight: 700;
  font-style: italic;
  color: #ffffff;
  text-shadow: 2px 3px 6px rgba(0, 20, 70, 0.55);
  letter-spacing: 6px;
}

.welcome-sub {
  font-size: 16px;
  color: rgba(255, 255, 255, 0.88);
  letter-spacing: 1px;
}

@keyframes xp-boot-slide {
  0% { transform: translateX(-44px); }
  100% { transform: translateX(170px); }
}

@media (max-width: 767px) {
  .welcome-text { font-size: 38px; }
  .boot-win { font-size: 34px; }
}
</style>
