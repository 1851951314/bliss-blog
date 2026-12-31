/**
 * 懒加载软件注册表
 * 所有内置桌面软件均通过 Vue defineAsyncComponent 异步懒加载，
 * 保证首屏仅加载桌面外壳与当前激活的文章/窗口，显著降低 1–5 Mbps 小带宽环境首屏耗时。
 */
import { defineAsyncComponent, type Component } from 'vue';

export type AppId =
  | 'explorer'
  | 'writer'
  | 'ttplayer'
  | 'stormplayer'
  | 'minesweeper'
  | 'msn'
  | 'paint'
  | 'cmd'
  | 'display'
  | 'mycomputer'
  | 'recyclebin'
  | 'ie6';

export interface AppDefinition {
  appId: AppId;
  title: string;
  icon: string;
  defaultWidth: number;
  defaultHeight: number;
  /** true = 单例（重复打开唤醒置顶）；false = 多例（写字板可同时打开多篇文章） */
  singleton: boolean;
  showOnDesktop: boolean;
  showInStartMenu: boolean;
  /** 仅放在开始菜单右侧灰色栏（如我的电脑、回收站） */
  startMenuRight?: boolean;
  component: Component;
}

export const appRegistry: AppDefinition[] = [
  {
    appId: 'mycomputer',
    title: '我的电脑',
    icon: 'mycomputer',
    defaultWidth: 520,
    defaultHeight: 460,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    startMenuRight: true,
    component: defineAsyncComponent(() => import('@/software/MyComputerApp.vue'))
  },
  {
    appId: 'explorer',
    title: '我的文档',
    icon: 'explorer',
    defaultWidth: 820,
    defaultHeight: 540,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    startMenuRight: true,
    component: defineAsyncComponent(() => import('@/software/ExplorerApp.vue'))
  },
  {
    appId: 'writer',
    title: '写字板',
    icon: 'writer',
    defaultWidth: 860,
    defaultHeight: 600,
    singleton: false,
    showOnDesktop: false,
    showInStartMenu: true,
    component: defineAsyncComponent(() => import('@/software/WriterApp.vue'))
  },
  {
    appId: 'ie6',
    title: 'Internet Explorer',
    icon: 'ie6',
    defaultWidth: 780,
    defaultHeight: 520,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    component: defineAsyncComponent(() => import('@/software/IE6LinksApp.vue'))
  },
  {
    appId: 'ttplayer',
    title: '千千静听',
    icon: 'ttplayer',
    defaultWidth: 360,
    defaultHeight: 470,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    component: defineAsyncComponent(() => import('@/software/TTPlayer/TTPlayerApp.vue'))
  },
  {
    appId: 'stormplayer',
    title: '暴风影音',
    icon: 'stormplayer',
    defaultWidth: 780,
    defaultHeight: 480,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    component: defineAsyncComponent(() => import('@/software/StormPlayerApp.vue'))
  },
  {
    appId: 'cmd',
    title: '命令提示符',
    icon: 'cmd',
    defaultWidth: 660,
    defaultHeight: 420,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    component: defineAsyncComponent(() => import('@/software/CmdApp.vue'))
  },
  {
    appId: 'display',
    title: '显示属性',
    icon: 'display',
    defaultWidth: 460,
    defaultHeight: 470,
    singleton: true,
    showOnDesktop: false,
    showInStartMenu: true,
    startMenuRight: true,
    component: defineAsyncComponent(() => import('@/software/DisplayPropsApp.vue'))
  },
  {
    appId: 'minesweeper',
    title: '扫雷',
    icon: 'minesweeper',
    defaultWidth: 340,
    defaultHeight: 430,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    component: defineAsyncComponent(() => import('@/software/Minesweeper/MinesweeperApp.vue'))
  },
  {
    appId: 'msn',
    title: 'MSN 留言板',
    icon: 'msn',
    defaultWidth: 520,
    defaultHeight: 520,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    component: defineAsyncComponent(() => import('@/software/MsnChatApp.vue'))
  },
  {
    appId: 'paint',
    title: '画图',
    icon: 'paint',
    defaultWidth: 720,
    defaultHeight: 540,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    component: defineAsyncComponent(() => import('@/software/PaintApp.vue'))
  },
  {
    appId: 'recyclebin',
    title: '回收站',
    icon: 'recyclebin',
    defaultWidth: 640,
    defaultHeight: 440,
    singleton: true,
    showOnDesktop: true,
    showInStartMenu: true,
    startMenuRight: true,
    component: defineAsyncComponent(() => import('@/software/RecycleBinApp.vue'))
  }
];

export const appRegistryMap: Record<AppId, AppDefinition> = Object.fromEntries(
  appRegistry.map((item) => [item.appId, item])
) as Record<AppId, AppDefinition>;
