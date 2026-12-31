/**
 * Web Audio API 复古提示音合成引擎
 * 零外部音频文件依赖，纯算法合成 XP 经典叮咚消息提示音、气泡弹出声、扫雷胜利/爆炸音效等。
 */
import { ref } from 'vue';

const STORAGE_KEY = 'xp-blog-sound-enabled';

/** 全局响应式音效开关（持久化至 localStorage） */
export const soundEnabled = ref<boolean>(
  typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) !== '0' : true
);

let audioCtx: AudioContext | null = null;

/** 懒加载并唤醒浏览器 AudioContext */
function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** 切换提示音开关 */
export function toggleSoundEnabled(): void {
  soundEnabled.value = !soundEnabled.value;
  try {
    localStorage.setItem(STORAGE_KEY, soundEnabled.value ? '1' : '0');
  } catch {
    // 忽略隐私模式下 localStorage 限制
  }
  if (soundEnabled.value) {
    playClick();
  }
}

/** 内部通用单音合成函数 */
function beep(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);

  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

/** 经典轻柔点击声 */
export function playClick(): void {
  if (!soundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  beep(ctx, 880, 0, 0.045, 'triangle', 0.04);
}

/** MSN 新消息清脆双音叮咚声 */
export function playMsnAlert(): void {
  if (!soundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  beep(ctx, 784, 0, 0.14, 'sine', 0.09);
  beep(ctx, 1046.5, 0.11, 0.22, 'sine', 0.08);
  beep(ctx, 1318.5, 0.22, 0.28, 'triangle', 0.05);
}

/** XP 淡黄色气泡提示弹出声 */
export function playBalloonPop(): void {
  if (!soundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  beep(ctx, 660, 0, 0.08, 'sine', 0.06);
  beep(ctx, 990, 0.06, 0.14, 'sine', 0.05);
}

/** 扫雷胜利欢呼音阶 */
export function playWinFanfare(): void {
  if (!soundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  beep(ctx, 523.25, 0, 0.12, 'triangle', 0.07);
  beep(ctx, 659.25, 0.1, 0.12, 'triangle', 0.07);
  beep(ctx, 783.99, 0.2, 0.12, 'triangle', 0.07);
  beep(ctx, 1046.5, 0.32, 0.35, 'triangle', 0.09);
}

/** 扫雷踩雷短促低频爆炸声 */
export function playExplosion(): void {
  if (!soundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  beep(ctx, 160, 0, 0.18, 'sawtooth', 0.09);
  beep(ctx, 95, 0.05, 0.32, 'square', 0.06);
}

/** 错误警示音 */
export function playError(): void {
  if (!soundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  beep(ctx, 320, 0, 0.12, 'square', 0.05);
  beep(ctx, 220, 0.11, 0.18, 'square', 0.05);
}

/** 仿 Windows XP 经典柔和四音上行开机和弦（Web Audio 合成） */
export function playXpStartup(): void {
  if (!soundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  beep(ctx, 311.13, 0, 0.28, 'sine', 0.07);    // Eb4
  beep(ctx, 466.16, 0.16, 0.24, 'sine', 0.07); // Bb4
  beep(ctx, 415.30, 0.34, 0.3, 'sine', 0.07);  // Ab4
  beep(ctx, 622.25, 0.52, 0.65, 'triangle', 0.06); // Eb5
  beep(ctx, 311.13, 0.52, 0.72, 'sine', 0.05);
}

/** 仿 Windows XP 经典四音下行关机和弦（Web Audio 合成） */
export function playXpShutdown(): void {
  if (!soundEnabled.value) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  beep(ctx, 622.25, 0, 0.22, 'sine', 0.065);
  beep(ctx, 466.16, 0.18, 0.22, 'sine', 0.065);
  beep(ctx, 415.30, 0.36, 0.24, 'sine', 0.065);
  beep(ctx, 311.13, 0.54, 0.55, 'sine', 0.07);
}
