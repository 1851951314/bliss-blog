<!--
  经典 Windows XP 蓝屏彩蛋（BsodOverlay.vue）
  仅由 cmd.exe 输入 bsod 命令触发，按任意键或点击安全返回桌面，绝不真实破坏数据。
-->
<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { useThemeStore } from '@/stores/themeStore';

const themeStore = useThemeStore();

function closeBsod(): void {
  themeStore.dismissBsod();
}

onMounted(() => {
  window.addEventListener('keydown', closeBsod);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', closeBsod);
});
</script>

<template>
  <div class="bsod-screen" @click="closeBsod">
    <pre class="bsod-text">
A problem has been detected and Windows has been shut down to prevent damage
to your computer.

NO_COFFEE_EXCEPTION_IN_NONPAGED_AREA

If this is the first time you've seen this stop error screen,
don't panic! This is just an Easter egg triggered from cmd.exe.
Your articles, MSN messages, and Rising Lion are completely safe.

Technical information:

*** STOP: 0x000000XP (0xDEADBEEF, 0x20011025, 0x00000000, 0x0000CAFE)

*** xp-web-os.sys - Address F86B5A89 base at F86B5000, DateStamp 3b7d855c

Beginning dump of physical memory
Physical memory dump complete.
Just kidding :)

&gt;&gt;&gt; 按任意键或点击屏幕安全返回 XP 桌面 &lt;&lt;&lt;
    </pre>
  </div>
</template>

<style scoped>
.bsod-screen {
  position: fixed;
  inset: 0;
  z-index: 13000;
  background: #0000aa;
  color: #ffffff;
  padding: 6vh 7vw;
  cursor: pointer;
  overflow: auto;
}

.bsod-text {
  margin: 0;
  font-family: 'Lucida Console', 'Courier New', ui-monospace, monospace;
  font-size: clamp(13px, 1.45vw, 18px);
  line-height: 1.55;
  white-space: pre-wrap;
  color: #ffffff;
}
</style>
