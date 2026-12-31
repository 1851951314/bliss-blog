<!--
  显示属性（DisplayPropsApp.vue）
  还原 Windows XP 控制面板「显示属性」多选项卡：
   - 外观与主题：经典蓝 (Luna) / 橄榄绿 (Olive) / 经典银 (Silver) 一键切换与迷你窗口实时预览
   - 屏幕保护程序：星空穿越 / 3D 变幻线 / 弹跳 XP 徽标 + 空闲等待时间 + 立即预览
-->
<script setup lang="ts">
import { ref } from 'vue';
import { useThemeStore, type ScreensaverType, type XpTheme } from '@/stores/themeStore';

const themeStore = useThemeStore();
const activeTab = ref<'appearance' | 'screensaver'>('appearance');

const THEME_OPTIONS: Array<{ id: XpTheme; name: string; desc: string; bar: string; start: string }> = [
  { id: 'luna-blue', name: '默认蓝 (Luna Blue)', desc: '最经典的 2001 年蓝绿配色', bar: 'linear-gradient(180deg,#3d95ff,#0054e3)', start: '#3ca637' },
  { id: 'luna-olive', name: '橄榄绿 (Olive Green)', desc: '温润的军绿配暖橙开始按钮', bar: 'linear-gradient(180deg,#b8c68f,#839a58)', start: '#d97a26' },
  { id: 'luna-silver', name: '经典银 (Silver)', desc: '利落冷冽的金属银灰质感', bar: 'linear-gradient(180deg,#e3e6ee,#99a1b5)', start: '#3ca637' }
];

const SAVER_OPTIONS: Array<{ id: ScreensaverType; name: string }> = [
  { id: 'starfield', name: '星空穿越 (Starfield)' },
  { id: 'mystify', name: '3D 变幻线 (Mystify)' },
  { id: 'logo', name: '弹跳 XP 徽标 (Win XP)' }
];

function onSaverChange(e: Event): void {
  themeStore.setScreensaver((e.target as HTMLSelectElement).value as ScreensaverType);
}

function onIdleChange(e: Event): void {
  themeStore.setIdleMinutes(Number((e.target as HTMLSelectElement).value) as 0 | 1 | 3 | 5);
}
</script>

<template>
  <div class="dp-root">
    <div class="dp-tabs">
      <button type="button" :class="{ active: activeTab === 'appearance' }" @click="activeTab = 'appearance'">
        外观与主题
      </button>
      <button type="button" :class="{ active: activeTab === 'screensaver' }" @click="activeTab = 'screensaver'">
        屏幕保护程序
      </button>
    </div>

    <div class="dp-panel">
      <!-- 外观选项卡 -->
      <div v-if="activeTab === 'appearance'" class="dp-appearance">
        <!-- 实时迷你预览窗 -->
        <div class="dp-preview-stage">
          <div class="mini-win" :class="themeStore.theme">
            <div class="mini-titlebar">
              <span>示例窗口</span>
              <span class="mini-x">×</span>
            </div>
            <div class="mini-body">
              <div>当前主题实时预览</div>
              <div class="mini-btn">确定</div>
            </div>
          </div>
          <div class="mini-taskbar" :class="themeStore.theme">
            <span class="mini-start">开始</span>
          </div>
        </div>

        <fieldset class="dp-group">
          <legend>色彩方案（切换后立即生效并自动记住）</legend>
          <div class="dp-theme-list">
            <button
              v-for="opt in THEME_OPTIONS"
              :key="opt.id"
              type="button"
              class="dp-theme-card"
              :class="{ active: themeStore.theme === opt.id }"
              @click="themeStore.setTheme(opt.id)"
            >
              <span class="swatch-bar" :style="{ background: opt.bar }">
                <span class="swatch-dot" :style="{ background: opt.start }" />
              </span>
              <div class="swatch-info">
                <strong>{{ opt.name }}</strong>
                <span>{{ opt.desc }}</span>
              </div>
            </button>
          </div>
        </fieldset>
      </div>

      <!-- 屏幕保护程序选项卡 -->
      <div v-else class="dp-saver">
        <div class="crt-wrap">
          <div class="crt-monitor">
            <div class="crt-screen">
              <div v-if="themeStore.screensaver === 'starfield'" class="crt-stars">✦ · ✧ * · ✦</div>
              <div v-else-if="themeStore.screensaver === 'mystify'" class="crt-mystify">◢ ◣ ◤ ◥</div>
              <div v-else class="crt-logo">Win XP</div>
            </div>
          </div>
          <div class="crt-stand" />
        </div>

        <fieldset class="dp-group">
          <legend>屏幕保护程序(S)</legend>
          <div class="dp-saver-row">
            <select :value="themeStore.screensaver" @change="onSaverChange">
              <option v-for="s in SAVER_OPTIONS" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select>
            <button type="button" @click="themeStore.startScreensaver()">预览(V)</button>
          </div>
          <div class="dp-saver-row">
            <label for="idle-select">空闲等待时间：</label>
            <select id="idle-select" :value="themeStore.idleMinutes" @change="onIdleChange">
              <option :value="0">永不自动启动</option>
              <option :value="1">1 分钟</option>
              <option :value="3">3 分钟</option>
              <option :value="5">5 分钟</option>
            </select>
          </div>
        </fieldset>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dp-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 10px 12px;
  background: #ece9d8;
}

.dp-tabs {
  display: flex;
  gap: 3px;
  margin-bottom: -1px;
  position: relative;
  z-index: 2;
}

.dp-tabs button {
  min-width: 0;
  padding: 5px 12px;
  border-radius: 4px 4px 0 0;
  border: 1px solid #919b9c;
  border-bottom: none;
  background: #e1decf;
  box-shadow: none;
  cursor: pointer;
}

.dp-tabs button.active {
  background: #fbfaf5;
  font-weight: 700;
  padding-bottom: 6px;
}

.dp-panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px;
  border: 1px solid #919b9c;
  background: #fbfaf5;
}

.dp-appearance,
.dp-saver {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dp-preview-stage {
  height: 132px;
  position: relative;
  border: 2px inset #7f9db9;
  background: linear-gradient(180deg, #3b82f6 0%, #93c5fd 58%, #5ca82d 58%, #357016 100%);
  overflow: hidden;
  padding: 16px 24px;
}

.mini-win {
  width: 210px;
  border: 2px solid #0054e3;
  border-radius: 5px 5px 2px 2px;
  background: #ece9d8;
  box-shadow: 2px 4px 10px rgba(0, 0, 0, 0.3);
  overflow: hidden;
}
.mini-win.luna-olive { border-color: #849364; }
.mini-win.luna-silver { border-color: #7d8594; }

.mini-titlebar {
  height: 20px;
  padding: 0 6px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  background: linear-gradient(180deg, #3d95ff, #0054e3);
}
.mini-win.luna-olive .mini-titlebar { background: linear-gradient(180deg, #b8c68f, #839a58); }
.mini-win.luna-silver .mini-titlebar { background: linear-gradient(180deg, #e3e6ee, #99a1b5); color: #1f2937; }

.mini-x {
  width: 14px;
  height: 14px;
  border-radius: 2px;
  background: #d84323;
  color: #fff;
  text-align: center;
  line-height: 13px;
  font-size: 11px;
}

.mini-body {
  padding: 10px;
  font-size: 11px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.mini-btn {
  padding: 2px 8px;
  border: 1px solid #003c74;
  background: #f5f4f0;
  border-radius: 2px;
}

.mini-taskbar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 22px;
  background: linear-gradient(180deg, #3183f5, #1941a5);
  display: flex;
  align-items: center;
}
.mini-taskbar.luna-olive { background: linear-gradient(180deg, #b9c98d, #6b7d42); }
.mini-taskbar.luna-silver { background: linear-gradient(180deg, #e4e7f0, #828a9c); }

.mini-start {
  height: 100%;
  padding: 0 12px;
  border-radius: 0 10px 10px 0;
  background: #3ca637;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 22px;
}
.mini-taskbar.luna-olive .mini-start { background: #d97a26; }

.dp-group {
  padding: 10px 12px;
}

.dp-theme-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dp-theme-card {
  width: 100%;
  padding: 8px 10px;
  min-width: 0;
  border: 1px solid #c5c2b8;
  border-radius: 4px;
  background: #fff;
  box-shadow: none;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
  cursor: pointer;
}

.dp-theme-card.active {
  border: 2px solid #0054e3;
  background: #eef5ff;
}

.swatch-bar {
  width: 56px;
  height: 26px;
  border-radius: 3px;
  display: flex;
  align-items: flex-end;
  padding: 3px;
  flex-shrink: 0;
}

.swatch-dot {
  width: 16px;
  height: 10px;
  border-radius: 2px;
}

.swatch-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}
.swatch-info span {
  font-size: 11px;
  color: #666;
}

.crt-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.crt-monitor {
  width: 220px;
  height: 148px;
  padding: 12px;
  border-radius: 8px;
  background: linear-gradient(180deg, #e5e2d5 0%, #c9c5b5 100%);
  border: 2px solid #8a8676;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.18);
}

.crt-screen {
  width: 100%;
  height: 100%;
  background: #05070a;
  border: 2px inset #333;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
}

.crt-stars { letter-spacing: 6px; font-size: 18px; opacity: 0.9; }
.crt-mystify { letter-spacing: 6px; font-size: 20px; color: #00e5ff; }
.crt-logo { font-size: 22px; font-weight: 700; color: #ffb900; }

.crt-stand {
  width: 80px;
  height: 16px;
  background: #c1bdb0;
  border: 1px solid #8a8676;
  border-top: none;
  border-radius: 0 0 8px 8px;
}

.dp-saver-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
.dp-saver-row select {
  flex: 1;
}
</style>
