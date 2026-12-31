<!--
  经典 Windows XP 关闭计算机弹窗与安全关机画面（ShutdownModal.vue）
  故意渲染在 .xp-desktop 灰度容器外层，这样桌面变黑白时弹窗本身保持鲜艳彩色，高度还原原版。
-->
<script setup lang="ts">
import XpIcon from '@/components/XpIcon.vue';
import { useThemeStore } from '@/stores/themeStore';

const themeStore = useThemeStore();
</script>

<template>
  <!-- 关闭计算机三键确认弹窗 -->
  <div
    v-if="themeStore.shutdownOpen"
    class="shutdown-backdrop"
    @click.self="themeStore.cancelShutdown()"
  >
    <div class="shutdown-dialog" role="dialog" aria-modal="true" aria-label="关闭计算机">
      <div class="sd-header">
        <span>关闭计算机</span>
        <XpIcon name="xp-logo" :size="24" />
      </div>

      <div class="sd-body">
        <button type="button" class="sd-action" @click="themeStore.startScreensaver()">
          <span class="sd-orb standby">☾</span>
          <span>待机(S)</span>
        </button>
        <button type="button" class="sd-action" @click="themeStore.confirmPowerOff()">
          <span class="sd-orb power">⏻</span>
          <span>关闭(U)</span>
        </button>
        <button type="button" class="sd-action" @click="themeStore.triggerReboot()">
          <span class="sd-orb restart">↻</span>
          <span>重新启动(R)</span>
        </button>
      </div>

      <div class="sd-footer">
        <button type="button" class="sd-cancel" @click="themeStore.cancelShutdown()">取消</button>
      </div>
    </div>
  </div>

  <!-- 关机后的安全提示黑屏（点击任意处重启开机） -->
  <div
    v-if="themeStore.powerOffScreen"
    class="poweroff-screen"
    @click="themeStore.triggerReboot()"
  >
    <div class="po-text">您现在可以安全地关闭计算机了。</div>
    <div class="po-sub">It is now safe to turn off your computer. (点击屏幕重新开机)</div>
  </div>
</template>

<style scoped>
.shutdown-backdrop {
  position: fixed;
  inset: 0;
  z-index: 10500;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.shutdown-dialog {
  width: 340px;
  max-width: 100%;
  border: 2px solid #002e8a;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
  overflow: hidden;
  font-family: Tahoma, 'Microsoft YaHei', sans-serif;
}

.sd-header {
  height: 46px;
  padding: 0 14px;
  background: linear-gradient(180deg, #0038a8 0%, #002e8a 100%);
  color: #fff;
  font-size: 17px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sd-body {
  padding: 26px 18px;
  background: linear-gradient(180deg, #7496f5 0%, #587ce0 100%);
  border-top: 2px solid #9ec2ff;
  border-bottom: 1px solid #3558b8;
  display: flex;
  justify-content: space-around;
  gap: 10px;
}

.sd-action {
  all: unset;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.55);
}

.sd-action:hover .sd-orb {
  transform: scale(1.08);
  filter: brightness(1.12);
}

.sd-orb {
  width: 40px;
  height: 40px;
  border-radius: 5px;
  border: 2px solid rgba(255, 255, 255, 0.9);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 20px;
  font-weight: 700;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  transition: transform 0.15s ease;
}

.sd-orb.standby {
  background: linear-gradient(180deg, #ffe066 0%, #e09f00 100%);
}
.sd-orb.power {
  background: linear-gradient(180deg, #ff795e 0%, #cc2914 100%);
}
.sd-orb.restart {
  background: linear-gradient(180deg, #8ee05e 0%, #2d9e2b 100%);
}

.sd-footer {
  height: 42px;
  padding: 0 14px;
  background: linear-gradient(180deg, #003399 0%, #002370 100%);
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.sd-cancel {
  padding: 3px 16px;
  min-width: 0;
  font-size: 12px;
  cursor: pointer;
}

.poweroff-screen {
  position: fixed;
  inset: 0;
  z-index: 12500;
  background: #000000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  cursor: pointer;
  text-align: center;
  padding: 20px;
}

.po-text {
  font-size: 28px;
  font-weight: 700;
  color: #ff9a2e;
  letter-spacing: 2px;
}

.po-sub {
  font-size: 13px;
  color: #888;
}
</style>
