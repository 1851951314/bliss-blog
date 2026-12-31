<!--
  Windows XP 命令提示符（CmdApp.vue — cmd.exe）
  支持完整极客彩蛋命令集，串联博客、音乐、主题、系统探针与蓝屏彩蛋：
   help / dir / open <slug> / cat <slug> / neofetch / music [play|pause|next|stop]
   theme <blue|olive|silver> / screensaver / ping <host> / matrix / ver / whoami / date / cls / exit / bsod
-->
<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useWindowStore } from '@/os/windowStore';
import { useAuthStore } from '@/stores/authStore';
import { useThemeStore, type XpTheme } from '@/stores/themeStore';
import { usePlayerStore } from '@/software/TTPlayer/playerStore';
import { api } from '@/utils/api';

const props = defineProps<{
  windowId: string;
}>();

const windowStore = useWindowStore();
const authStore = useAuthStore();
const themeStore = useThemeStore();
const playerStore = usePlayerStore();

const outputLines = ref<Array<{ id: number; text: string; color?: string }>>([
  { id: 1, text: 'Microsoft Windows XP [版本 5.1.2600]' },
  { id: 2, text: '(C) 版权所有 1985-2026 XP Web OS。' },
  { id: 3, text: '输入 help 查看可用命令，输入 neofetch 查看系统信息，输入 bsod 体验经典蓝屏彩蛋。', color: '#7ee787' }
]);

const inputCmd = ref('');
const history = ref<string[]>([]);
const historyIdx = ref(-1);
const scrollRef = ref<HTMLElement | null>(null);
const inputRef = ref<HTMLInputElement | null>(null);

// Matrix 代码雨开关
const matrixActive = ref(false);
const matrixCanvasRef = ref<HTMLCanvasElement | null>(null);
let matrixTimer: number | null = null;
let lineCounter = 10;

function print(text: string, color?: string): void {
  lineCounter += 1;
  outputLines.value.push({ id: lineCounter, text, color });
  nextTick(() => {
    if (scrollRef.value) scrollRef.value.scrollTop = scrollRef.value.scrollHeight;
  });
}

function focusInput(): void {
  if (!matrixActive.value) inputRef.value?.focus();
}

function startMatrix(): void {
  matrixActive.value = true;
  nextTick(() => {
    const canvas = matrixCanvasRef.value;
    if (!canvas) return;
    const rect = canvas.parentElement?.getBoundingClientRect();
    canvas.width = Math.max(300, Math.floor(rect?.width || 560));
    canvas.height = Math.max(200, Math.floor(rect?.height || 340));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cols = Math.floor(canvas.width / 14);
    const drops = new Array<number>(cols).fill(1);
    const chars = '01ABCDEFGHIJKLMNOPQRSTUVWXYZ$#@XP2001';

    if (matrixTimer) window.clearInterval(matrixTimer);
    matrixTimer = window.setInterval(() => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#00ff41';
      ctx.font = '13px ui-monospace, Consolas, monospace';

      for (let i = 0; i < drops.length; i++) {
        const ch = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillText(ch, i * 14, drops[i] * 14);
        if (drops[i] * 14 > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i] += 1;
      }
    }, 55);
  });
}

function stopMatrix(): void {
  if (!matrixActive.value) return;
  matrixActive.value = false;
  if (matrixTimer) {
    window.clearInterval(matrixTimer);
    matrixTimer = null;
  }
  nextTick(() => inputRef.value?.focus());
}

async function runCommand(rawInput: string): Promise<void> {
  const trimmed = rawInput.trim();
  print(`C:\\XP-Blog> ${trimmed}`, '#e5e7eb');
  if (!trimmed) return;

  history.value.push(trimmed);
  historyIdx.value = history.value.length;

  const [cmdRaw, ...args] = trimmed.split(/\s+/);
  const cmd = cmdRaw.toLowerCase();
  const argStr = args.join(' ');

  switch (cmd) {
    case 'help':
      print('可用命令：');
      print('  help                      显示本帮助信息');
      print('  dir / ls                  列出全部已发布文章与 slug');
      print('  open <slug>               用「写字板」打开指定文章');
      print('  cat <slug>                在终端查看文章前 12 行摘要');
      print('  neofetch                  显示 XP 旗标与实时 Debian 13 探针');
      print('  music [play|pause|next|stop] 控制千千静听播放器');
      print('  theme <blue|olive|silver> 切换桌面 XP 主题');
      print('  screensaver               立即启动全屏屏保');
      print('  ping [host]               模拟 Ping 网络延迟');
      print('  matrix                    启动绿色代码雨（按任意键退出）');
      print('  bsod                      触发经典蓝屏彩蛋（安全可恢复）');
      print('  ver / whoami / date       查看系统版本 / 用户 / 日期');
      print('  cls / clear               清屏');
      print('  exit                      关闭命令提示符');
      break;

    case 'cls':
    case 'clear':
      outputLines.value = [];
      break;

    case 'ver':
      print('Microsoft Windows XP Web OS [Version 5.1.2600 · Debian 13 Lite]');
      break;

    case 'whoami':
      print(authStore.authenticated ? `xp-web-os\\${authStore.username} (Administrator)` : 'xp-web-os\\guest');
      break;

    case 'date':
      print(new Date().toLocaleString('zh-CN'));
      break;

    case 'dir':
    case 'ls':
      try {
        const res = await api.getPosts({ status: 'published', sort: 'newest' });
        print(' 驱动器 C 中的卷是 XP-BLOG');
        print(` C:\\Documents\\Posts 的目录 (${res.items.length} 篇)`);
        for (const p of res.items) {
          print(`  ${p.created_at.slice(0, 10)}   ${String(p.views).padStart(4)} 阅读   ${p.slug.padEnd(36)} ${p.title}`);
        }
      } catch (err) {
        print(`错误：${err instanceof Error ? err.message : '无法读取文章'}`, '#f87171');
      }
      break;

    case 'open':
      if (!argStr) {
        print('用法: open <slug>（先输入 dir 查看文章 slug）', '#fbbf24');
      } else {
        windowStore.openApp('writer', { title: `写字板 - ${argStr}`, props: { slug: argStr } });
        print(`正在用写字板打开: ${argStr} ...`, '#7ee787');
      }
      break;

    case 'cat':
      if (!argStr) {
        print('用法: cat <slug>', '#fbbf24');
      } else {
        try {
          const res = await api.getPostBySlug(argStr, true);
          const lines = (res.item.content_md || '').split('\n').slice(0, 12);
          for (const l of lines) print(l);
          print('--- (输入 open ' + argStr + ' 查看完整排版) ---', '#93c5fd');
        } catch (err) {
          print(`找不到文章: ${argStr}`, '#f87171');
        }
      }
      break;

    case 'neofetch':
      try {
        const s = await api.getSystemStats();
        const rssMb = (s.processMemory.rssBytes / 1024 / 1024).toFixed(1);
        const memUsed = (s.memory.usedBytes / 1024 / 1024).toFixed(0);
        const memTot = (s.memory.totalBytes / 1024 / 1024).toFixed(0);
        const hrs = Math.floor(s.uptimeSeconds / 3600);
        const mins = Math.floor((s.uptimeSeconds % 3600) / 60);
        print('   ██████  ██████    XP Web OS (Retro Blog)', '#38bdf8');
        print(`   ██████  ██████    OS: ${s.platform} ${s.release} (${s.arch})`, '#38bdf8');
        print(`                     Host: ${s.hostname}`, '#e5e7eb');
        print(`   ██████  ██████    CPU: ${s.cpuCores} Cores (${s.cpuUsagePercent.toFixed(1)}%)`, '#a3e635');
        print(`   ██████  ██████    Memory: ${memUsed}MB / ${memTot}MB (${s.memory.usagePercent.toFixed(1)}%)`, '#facc15');
        print(`                     Node RSS: ${rssMb} MB | Uptime: ${hrs}h ${mins}m | Online: ${s.onlineCount}`, '#7ee787');
      } catch {
        print('探针暂时不可用。', '#f87171');
      }
      break;

    case 'music': {
      const sub = (args[0] || 'play').toLowerCase();
      if (sub === 'play') {
        await playerStore.loadPlaylist();
        if (!playerStore.isPlaying) await playerStore.togglePlay();
        print(`♪ 正在播放: ${playerStore.currentTrack?.title || '无曲目'}`, '#7ee787');
      } else if (sub === 'pause') {
        if (playerStore.isPlaying) await playerStore.togglePlay();
        print('♪ 已暂停播放');
      } else if (sub === 'next') {
        playerStore.nextTrack();
        print('♪ 已切换至下一曲');
      } else if (sub === 'stop') {
        playerStore.stop();
        print('♪ 已停止播放');
      } else {
        print('用法: music [play|pause|next|stop]', '#fbbf24');
      }
      break;
    }

    case 'theme': {
      const map: Record<string, XpTheme> = {
        blue: 'luna-blue',
        olive: 'luna-olive',
        silver: 'luna-silver'
      };
      const target = map[(args[0] || '').toLowerCase()];
      if (!target) {
        print('用法: theme <blue|olive|silver>', '#fbbf24');
      } else {
        themeStore.setTheme(target);
        print(`主题已切换为: ${target}`, '#7ee787');
      }
      break;
    }

    case 'screensaver':
      themeStore.startScreensaver();
      break;

    case 'ping': {
      const host = argStr || 'xp-blog.local';
      print(`正在 Ping ${host} 具有 32 字节的数据:`);
      for (let i = 0; i < 4; i++) {
        await new Promise((r) => window.setTimeout(r, 260));
        const ms = 1 + Math.floor(Math.random() * 14);
        print(`来自 ${host} 的回复: 字节=32 时间=${ms}ms TTL=64`, '#7ee787');
      }
      print(`Ping ${host} 的统计信息: 已发送=4，已接收=4，丢失=0 (0% 丢失)`);
      break;
    }

    case 'matrix':
      print('正在进入矩阵...（按任意键或点击退出）', '#4ade80');
      startMatrix();
      break;

    case 'bsod':
      themeStore.triggerBsod();
      break;

    case 'exit':
      windowStore.closeWindow(props.windowId);
      break;

    default:
      print(`'${cmdRaw}' 不是内部或外部命令，也不是可运行的程序。输入 help 查看可用命令。`, '#f87171');
  }
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (history.value.length > 0 && historyIdx.value > 0) {
      historyIdx.value -= 1;
      inputCmd.value = history.value[historyIdx.value];
    }
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (historyIdx.value < history.value.length - 1) {
      historyIdx.value += 1;
      inputCmd.value = history.value[historyIdx.value];
    } else {
      historyIdx.value = history.value.length;
      inputCmd.value = '';
    }
  }
}

function onSubmit(): void {
  const val = inputCmd.value;
  inputCmd.value = '';
  void runCommand(val);
}

onMounted(() => {
  nextTick(() => inputRef.value?.focus());
});

onBeforeUnmount(() => {
  if (matrixTimer) window.clearInterval(matrixTimer);
});
</script>

<template>
  <div class="cmd-root" @click="focusInput">
    <!-- Matrix 代码雨覆盖层 -->
    <div v-if="matrixActive" class="matrix-wrap" tabindex="0" @click="stopMatrix" @keydown="stopMatrix">
      <canvas ref="matrixCanvasRef" class="matrix-canvas" />
      <div class="matrix-tip">点击屏幕或按任意键退出 Matrix</div>
    </div>

    <div v-show="!matrixActive" ref="scrollRef" class="cmd-scroll">
      <div
        v-for="line in outputLines"
        :key="line.id"
        class="cmd-line"
        :style="{ color: line.color || '#d4d4d4' }"
      >
        {{ line.text }}
      </div>

      <form class="cmd-prompt-row" @submit.prevent="onSubmit">
        <span class="cmd-prompt">C:\XP-Blog&gt;</span>
        <input
          ref="inputRef"
          v-model="inputCmd"
          type="text"
          spellcheck="false"
          autocomplete="off"
          class="cmd-input"
          @keydown="onKeyDown"
        />
      </form>
    </div>
  </div>
</template>

<style scoped>
.cmd-root {
  position: relative;
  height: 100%;
  min-height: 0;
  background: #000000;
  color: #d4d4d4;
  font-family: 'Lucida Console', 'Consolas', ui-monospace, monospace;
  font-size: 13px;
  cursor: text;
}

.cmd-scroll {
  height: 100%;
  overflow-y: auto;
  padding: 10px 12px 18px;
}

.cmd-line {
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}

.cmd-prompt-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}

.cmd-prompt {
  color: #ffffff;
  flex-shrink: 0;
}

.cmd-input {
  flex: 1;
  min-width: 0;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  box-shadow: none;
  color: #ffffff;
  font-family: inherit;
  font-size: inherit;
  height: auto;
}

.matrix-wrap {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  cursor: pointer;
}

.matrix-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.matrix-tip {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  padding: 3px 10px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.72);
  color: #4ade80;
  font-size: 11px;
}
</style>
