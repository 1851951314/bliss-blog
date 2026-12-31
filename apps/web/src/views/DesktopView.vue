<!--
  XP 桌面路由视图（DesktopView.vue）
  负责处理深链接与窗口焦点之间的双向同步：
   - `/`：首次进入时自动打开“我的文档”窗口，避免空屏
   - `/post/:slug`：进入桌面后自动打开并置顶对应文章的“写字板”窗口
   - 切换焦点文章窗口时自动通过 router.replace 更新 URL，方便直接分享
-->
<script setup lang="ts">
import { onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Desktop from '@/os/Desktop.vue';
import { useWindowStore } from '@/os/windowStore';
import { useAuthStore } from '@/stores/authStore';
import { useMsnStore } from '@/stores/msnStore';
import { useThemeStore } from '@/stores/themeStore';

const route = useRoute();
const router = useRouter();
const windowStore = useWindowStore();
const authStore = useAuthStore();
const msnStore = useMsnStore();
const themeStore = useThemeStore();

/** 根据当前路由打开对应初始窗口（首页 `/` 默认保持纯净桌面，不自动弹出我的文档） */
function syncFromRoute(slugParam: unknown): void {
  const slug = typeof slugParam === 'string' && slugParam.trim() ? slugParam.trim() : '';
  if (slug) {
    windowStore.openApp('writer', {
      title: `写字板 - ${slug}`,
      props: { slug }
    });
  }
}

// 焦点窗口变化时，同步 URL（避免与外部路由跳转形成死循环）
watch(
  () => [windowStore.activeWindow?.instanceId, windowStore.activeWindow?.props?.slug] as const,
  () => {
    const active = windowStore.activeWindow;
    const currentRouteSlug = typeof route.params.slug === 'string' ? route.params.slug : '';

    if (active && active.appId === 'writer') {
      const targetSlug = typeof active.props.slug === 'string' ? active.props.slug : '';
      if (targetSlug && targetSlug !== currentRouteSlug) {
        void router.replace(`/post/${encodeURIComponent(targetSlug)}`);
      }
    } else if (currentRouteSlug) {
      void router.replace('/');
    }
  }
);

// 路由参数外部变化时打开对应文章
watch(
  () => route.params.slug,
  (nextSlug) => {
    if (typeof nextSlug === 'string' && nextSlug) {
      const active = windowStore.activeWindow;
      if (!(active && active.appId === 'writer' && active.props.slug === nextSlug)) {
        syncFromRoute(nextSlug);
      }
    }
  }
);

onMounted(() => {
  document.body.classList.remove('admin-mode');
  void authStore.fetchMe();
  void msnStore.fetchMessages();
  msnStore.connectStream();
  // 首次访问 `/` 桌面时播放一次 XP 开机 Welcome 欢迎屏（/post/:slug 深链接直达阅读不打扰）
  if (!route.params.slug) {
    themeStore.maybeBootOnVisit();
  }
  syncFromRoute(route.params.slug);
});
</script>

<template>
  <Desktop />
</template>
