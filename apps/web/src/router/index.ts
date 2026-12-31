/**
 * Vue Router 路由表
 *  - `/` 与 `/post/:slug`：进入 XP 复古桌面并支持文章深链接分享
 *  - `/admin`：异步懒加载独立现代全屏管理后台，跳过 XP 桌面外壳
 */
import { createRouter, createWebHistory } from 'vue-router';
import DesktopView from '@/views/DesktopView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'desktop',
      component: DesktopView
    },
    {
      path: '/post/:slug',
      name: 'post',
      component: DesktopView
    },
    {
      path: '/admin',
      name: 'admin',
      component: () => import('@/views/AdminView.vue')
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/'
    }
  ]
});
