<!--
  Windows XP 经典全屏 Canvas 屏幕保护程序（ScreensaverOverlay.vue）
  内置 3 种零资源经典模式：
   - starfield：星空穿越
   - mystify：3D 变幻几何折线
   - logo：弹跳 XP 徽标
  晃动鼠标（> 14px）、点击或按任意键立即退出。
-->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useThemeStore } from '@/stores/themeStore';

const themeStore = useThemeStore();
const canvasRef = ref<HTMLCanvasElement | null>(null);
let rafId: number | null = null;
let startMouse: { x: number; y: number } | null = null;

function exitScreensaver(): void {
  themeStore.stopScreensaver();
}

function onMouseMove(e: MouseEvent): void {
  if (!startMouse) {
    startMouse = { x: e.clientX, y: e.clientY };
    return;
  }
  if (Math.hypot(e.clientX - startMouse.x, e.clientY - startMouse.y) > 14) {
    exitScreensaver();
  }
}

function startAnimation(): void {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();

  const mode = themeStore.screensaver;

  if (mode === 'starfield') {
    const stars = Array.from({ length: 220 }, () => ({
      x: (Math.random() - 0.5) * canvas.width * 2,
      y: (Math.random() - 0.5) * canvas.height * 2,
      z: Math.random() * canvas.width
    }));

    const frame = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, 0, w, h);

      for (const s of stars) {
        const px = (s.x / s.z) * (w / 2) + w / 2;
        const py = (s.y / s.z) * (h / 2) + h / 2;
        s.z -= 7;
        if (s.z <= 2) {
          s.x = (Math.random() - 0.5) * w * 2;
          s.y = (Math.random() - 0.5) * h * 2;
          s.z = w;
          continue;
        }
        const nx = (s.x / s.z) * (w / 2) + w / 2;
        const ny = (s.y / s.z) * (h / 2) + h / 2;
        const alpha = Math.max(0.15, 1 - s.z / w);
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
        ctx.lineWidth = Math.max(1, alpha * 2.2);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(nx, ny);
        ctx.stroke();
      }
      rafId = window.requestAnimationFrame(frame);
    };
    frame();
  } else if (mode === 'mystify') {
    const makePoly = (color: string) => ({
      color,
      pts: Array.from({ length: 4 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() * 3 + 2) * (Math.random() > 0.5 ? 1 : -1),
        vy: (Math.random() * 3 + 2) * (Math.random() > 0.5 ? 1 : -1)
      })),
      history: [] as Array<Array<{ x: number; y: number }>>
    });

    const polys = [makePoly('#00e5ff'), makePoly('#ff4fd8')];
    const frame = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      for (const poly of polys) {
        for (const p of poly.pts) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x <= 0 || p.x >= w) p.vx *= -1;
          if (p.y <= 0 || p.y >= h) p.vy *= -1;
        }
        poly.history.push(poly.pts.map((p) => ({ x: p.x, y: p.y })));
        if (poly.history.length > 14) poly.history.shift();

        poly.history.forEach((snap, idx) => {
          const alpha = (idx + 1) / poly.history.length;
          ctx.strokeStyle = poly.color;
          ctx.globalAlpha = alpha * 0.85;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(snap[0].x, snap[0].y);
          for (let i = 1; i < snap.length; i++) ctx.lineTo(snap[i].x, snap[i].y);
          ctx.closePath();
          ctx.stroke();
        });
      }
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(frame);
    };
    frame();
  } else {
    // 弹跳 XP 徽标
    let x = 100;
    let y = 100;
    let vx = 3.2;
    let vy = 2.6;
    const bw = 180;
    const bh = 74;
    const colors = ['#f25022', '#7fba00', '#00a4ef', '#ffb900'];
    let colorIdx = 0;

    const frame = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      x += vx;
      y += vy;
      if (x <= 0 || x + bw >= w) {
        vx *= -1;
        colorIdx = (colorIdx + 1) % colors.length;
      }
      if (y <= 0 || y + bh >= h) {
        vy *= -1;
        colorIdx = (colorIdx + 1) % colors.length;
      }

      // 简易四色 Windows 窗格 + 文字
      ctx.fillStyle = '#f25022'; ctx.fillRect(x + 12, y + 14, 18, 18);
      ctx.fillStyle = '#7fba00'; ctx.fillRect(x + 34, y + 14, 18, 18);
      ctx.fillStyle = '#00a4ef'; ctx.fillRect(x + 12, y + 36, 18, 18);
      ctx.fillStyle = '#ffb900'; ctx.fillRect(x + 34, y + 36, 18, 18);

      ctx.fillStyle = colors[colorIdx];
      ctx.font = 'bold 28px Tahoma, sans-serif';
      ctx.fillText('Win XP', x + 64, y + 48);

      rafId = window.requestAnimationFrame(frame);
    };
    frame();
  }
}

onMounted(() => {
  startAnimation();
  window.addEventListener('keydown', exitScreensaver);
});

onBeforeUnmount(() => {
  if (rafId !== null) window.cancelAnimationFrame(rafId);
  window.removeEventListener('keydown', exitScreensaver);
});
</script>

<template>
  <div class="ss-overlay" @mousemove="onMouseMove" @mousedown="exitScreensaver">
    <canvas ref="canvasRef" class="ss-canvas" />
    <div class="ss-hint">移动鼠标或按任意键退出屏幕保护程序</div>
  </div>
</template>

<style scoped>
.ss-overlay {
  position: fixed;
  inset: 0;
  z-index: 11500;
  background: #000;
  cursor: none;
}

.ss-canvas {
  display: block;
  width: 100%;
  height: 100%;
}

.ss-hint {
  position: fixed;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  color: rgba(255, 255, 255, 0.42);
  font-size: 12px;
  pointer-events: none;
}
</style>
