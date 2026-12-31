/**
 * XP Web OS 前端应用入口
 */
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import '@/styles/loadXpCss';
import '@/styles/xp-theme.css';
import App from './App.vue';
import { router } from './router';

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount('#app');
