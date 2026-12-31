<!--
  XP 底部任务栏、两栏式开始菜单与系统托盘
  包含：
   - 绿色“开始”按钮与两栏式菜单（常用软件、我的电脑、回收站、/admin、登录/注销）
   - 打开的窗口任务按钮条
   - 系统托盘：实时在线人数、提示音开关、千千静听播放态、实时时钟
   - XP 淡黄色可关闭气泡通知（点击直达 MSN 留言板）
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import XpIcon from '@/components/XpIcon.vue';
import { useAuthStore } from '@/stores/authStore';
import { useMsnStore } from '@/stores/msnStore';
import { useThemeStore } from '@/stores/themeStore';
import { usePlayerStore } from '@/software/TTPlayer/playerStore';
import { soundEnabled, toggleSoundEnabled } from '@/utils/sound';
import { appRegistry, type AppId } from './appRegistry';
import { useWindowStore } from './windowStore';

const windowStore = useWindowStore();
const authStore = useAuthStore();
const msnStore = useMsnStore();
const themeStore = useThemeStore();
const playerStore = usePlayerStore();
const router = useRouter();

const startMenuOpen = ref(false);
const currentTime = ref('');
let clockTimer: number | null = null;

const leftApps = computed(() => appRegistry.filter((a) => a.showInStartMenu && !a.startMenuRight));
const rightApps = computed(() => appRegistry.filter((a) => a.showInStartMenu && a.startMenuRight));

function updateClock(): void {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  currentTime.value = `${hh}:${mm}`;
}

function toggleStartMenu(): void {
  startMenuOpen.value = !startMenuOpen.value;
}

function launchFromMenu(appId: AppId): void {
  startMenuOpen.value = false;
  windowStore.openApp(appId);
}

function openNewPost(): void {
  startMenuOpen.value = false;
  windowStore.openApp('writer', {
    title: '写字板 - 新建文章',
    forceNew: true,
    props: { isNew: true, initialEdit: true }
  });
}

function goAdmin(): void {
  startMenuOpen.value = false;
  void router.push('/admin');
}

function handleAuthClick(): void {
  startMenuOpen.value = false;
  if (authStore.authenticated) {
    void authStore.logout();
  } else {
    authStore.openLoginDialog();
  }
}

function handleShutdownClick(): void {
  startMenuOpen.value = false;
  themeStore.openShutdown();
}

function onBalloonClick(): void {
  const target = msnStore.balloon?.targetAppId as AppId | undefined;
  msnStore.dismissBalloon();
  if (target) {
    windowStore.openApp(target);
  }
}

function onGlobalClick(ev: MouseEvent): void {
  if (!startMenuOpen.value) return;
  const target = ev.target as HTMLElement;
  if (!target.closest('.xp-start-menu') && !target.closest('.xp-start-btn')) {
    startMenuOpen.value = false;
  }
}

onMounted(() => {
  updateClock();
  clockTimer = window.setInterval(updateClock, 15000);
  window.addEventListener('mousedown', onGlobalClick);
});

onBeforeUnmount(() => {
  if (clockTimer) window.clearInterval(clockTimer);
  window.removeEventListener('mousedown', onGlobalClick);
});
</script>

<template>
  <!-- 两栏式 XP 开始菜单 -->
  <div v-if="startMenuOpen" class="xp-start-menu" role="menu">
    <div class="xp-start-header">
      <div class="xp-start-avatar">
        <XpIcon :name="authStore.authenticated ? 'msn-cat' : 'user'" :size="28" />
      </div>
      <div>
        <div>{{ authStore.authenticated ? `${authStore.username} (站长)` : 'XP 访客用户' }}</div>
        <div style="font-size: 11px; font-weight: 400; opacity: 0.9">
          {{ authStore.authenticated ? '已解锁写作与后台权限' : '欢迎光临 XP Web OS' }}
        </div>
      </div>
    </div>

    <div class="xp-start-body">
      <div class="xp-start-left">
        <button
          v-for="app in leftApps"
          :key="app.appId"
          type="button"
          class="xp-start-item"
          @click="launchFromMenu(app.appId)"
        >
          <XpIcon :name="app.icon" :size="22" />
          <span>{{ app.title }}</span>
        </button>
        <template v-if="authStore.authenticated">
          <div class="xp-start-sep" />
          <button type="button" class="xp-start-item" @click="openNewPost">
            <XpIcon name="post" :size="22" />
            <span><strong>新建文章...</strong></span>
          </button>
        </template>
      </div>

      <div class="xp-start-right">
        <button
          v-for="app in rightApps"
          :key="app.appId"
          type="button"
          class="xp-start-item"
          @click="launchFromMenu(app.appId)"
        >
          <XpIcon :name="app.icon" :size="20" />
          <span><strong>{{ app.title }}</strong></span>
        </button>
        <div class="xp-start-sep" />
        <button type="button" class="xp-start-item" @click="goAdmin">
          <XpIcon name="admin" :size="20" />
          <span>管理后台 (/admin)</span>
        </button>
        <a
          class="xp-start-item"
          href="/rss.xml"
          target="_blank"
          rel="noopener noreferrer"
          style="text-decoration: none"
          @click="startMenuOpen = false"
        >
          <XpIcon name="rss" :size="20" />
          <span>RSS 订阅</span>
        </a>
        <button
          type="button"
          class="xp-start-item"
          @click="windowStore.showLion = !windowStore.showLion; startMenuOpen = false"
        >
          <XpIcon name="lion" :size="20" />
          <span>{{ windowStore.showLion ? '隐藏瑞星小狮子' : '召回瑞星小狮子' }}</span>
        </button>
      </div>
    </div>

    <div class="xp-start-footer">
      <button type="button" class="xp-start-footer-btn" @click="handleAuthClick">
        <XpIcon name="lock" :size="15" />
        <span>{{ authStore.authenticated ? '退出登录' : '管理员登录' }}</span>
      </button>
      <button type="button" class="xp-start-footer-btn shutdown" @click="handleShutdownClick">
        <XpIcon name="shutdown" :size="15" />
        <span>关闭计算机</span>
      </button>
    </div>
  </div>

  <!-- XP 淡黄色气泡通知 -->
  <div v-if="msnStore.balloon" class="xp-balloon" role="status" @click="onBalloonClick">
    <div class="xp-balloon-header">
      <span>{{ msnStore.balloon.title }}</span>
      <button
        type="button"
        class="xp-balloon-close"
        aria-label="关闭通知"
        @click.stop="msnStore.dismissBalloon()"
      >
        ×
      </button>
    </div>
    <div class="xp-balloon-text">{{ msnStore.balloon.text }}</div>
  </div>

  <!-- 底部任务栏 -->
  <footer class="xp-taskbar">
    <button
      type="button"
      class="xp-start-btn"
      :class="{ open: startMenuOpen }"
      @click="toggleStartMenu"
    >
      <XpIcon name="xp-logo" :size="20" />
      <span>开始</span>
    </button>

    <!-- 已打开窗口列表 -->
    <div class="xp-task-list">
      <button
        v-for="win in windowStore.windows"
        :key="win.instanceId"
        type="button"
        class="xp-task-item"
        :class="{ active: !win.minimized && windowStore.activeWindow?.instanceId === win.instanceId }"
        :title="win.title"
        @click="windowStore.toggleTaskbarWindow(win.instanceId)"
      >
        <XpIcon :name="win.icon" :size="15" />
        <span class="xp-task-item-label">{{ win.title }}</span>
      </button>
    </div>

    <!-- 系统托盘 -->
    <div class="xp-tray">
      <button
        v-if="playerStore.isPlaying"
        type="button"
        class="xp-tray-btn"
        title="千千静听正在播放，点击打开"
        @click="windowStore.openApp('ttplayer')"
      >
        <XpIcon name="ttplayer" :size="15" />
      </button>

      <button
        type="button"
        class="xp-tray-btn"
        :title="`当前在线人数：${msnStore.onlineCount}（点击打开 MSN）`"
        @click="windowStore.openApp('msn')"
      >
        <XpIcon name="user" :size="14" />
        <span>{{ msnStore.onlineCount }}</span>
        <span v-if="msnStore.unreadCount > 0" class="xp-unread-badge">
          {{ msnStore.unreadCount }}
        </span>
      </button>

      <button
        type="button"
        class="xp-tray-btn"
        :title="soundEnabled ? '提示音已开启（点击静音）' : '提示音已静音（点击开启）'"
        @click="toggleSoundEnabled()"
      >
        <XpIcon :name="soundEnabled ? 'sound-on' : 'sound-off'" :size="15" />
      </button>

      <span class="xp-tray-clock" :title="new Date().toLocaleDateString('zh-CN')">
        {{ currentTime }}
      </span>
    </div>
  </footer>
</template>

<style scoped>
.xp-start-footer-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  min-width: 0;
  border: 1px solid rgba(255, 255, 255, 0.45);
  border-radius: 3px;
  background: linear-gradient(180deg, #5da4ff 0%, #2a6de0 100%);
  color: #fff;
  font-size: 12px;
  cursor: pointer;
}

.xp-start-footer-btn:hover {
  filter: brightness(1.1);
}

.xp-start-footer-btn.shutdown {
  background: linear-gradient(180deg, #f3886e 0%, #c93b21 100%);
}

.xp-unread-badge {
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  border-radius: 8px;
  background: #e53935;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 14px;
  text-align: center;
}
</style>
