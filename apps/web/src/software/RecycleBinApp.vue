<!--
  回收站（RecycleBinApp.vue）— 废稿与碎碎念
  展示 status = 'trash' 的废稿与日常碎碎念；双击可用写字板阅读；
  管理员登录后可直接还原或彻底删除。
-->
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { useWindowStore } from '@/os/windowStore';
import { useAuthStore } from '@/stores/authStore';
import { api, type PostItem } from '@/utils/api';

const windowStore = useWindowStore();
const authStore = useAuthStore();

const items = ref<PostItem[]>([]);
const loading = ref(false);
const errorMsg = ref('');

async function loadTrash(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await api.getPosts({ status: 'trash', sort: 'newest' });
    items.value = res.items;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '读取回收站失败';
  } finally {
    loading.value = false;
  }
}

function openInWriter(post: PostItem): void {
  windowStore.openApp('writer', {
    title: `写字板 - ${post.title}`,
    props: { slug: post.slug }
  });
}

async function restorePost(post: PostItem): Promise<void> {
  try {
    await api.updatePost(post.id, { status: 'published' });
    items.value = items.value.filter((i) => i.id !== post.id);
    windowStore.triggerDesktopRefresh();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '还原失败';
  }
}

async function hardDelete(post: PostItem): Promise<void> {
  if (!window.confirm(`确定彻底删除「${post.title}」吗？此操作不可撤销！`)) return;
  try {
    await api.deletePost(post.id, true);
    items.value = items.value.filter((i) => i.id !== post.id);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '彻底删除失败';
  }
}

watch(() => windowStore.desktopRefreshTick, () => void loadTrash());
onMounted(() => void loadTrash());
</script>

<template>
  <div class="rb-root">
    <div class="rb-banner">
      <XpIcon name="recyclebin" :size="28" />
      <div>
        <strong>回收站 · 废稿与碎碎念</strong>
        <div class="rb-sub">双击任意条目可在写字板中阅读；站长可直接还原或彻底删除。</div>
      </div>
      <button type="button" class="rb-refresh" @click="loadTrash">刷新</button>
    </div>

    <div class="rb-content">
      <div v-if="loading" class="rb-state">正在翻找废纸篓...</div>
      <div v-else-if="errorMsg" class="rb-state err">{{ errorMsg }}</div>
      <div v-else-if="items.length === 0" class="rb-state">回收站空空如也 ✨</div>
      <table v-else class="rb-table">
        <thead>
          <tr>
            <th>标题</th>
            <th style="width: 100px">删除/更新日期</th>
            <th style="width: 140px">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in items" :key="item.id" @dblclick="openInWriter(item)">
            <td>
              <div class="rb-name-cell">
                <XpIcon name="post" :size="18" />
                <div>
                  <div class="rb-title">{{ item.title }}</div>
                  <div class="rb-summary">{{ item.summary }}</div>
                </div>
              </div>
            </td>
            <td>{{ item.updated_at.slice(0, 10) }}</td>
            <td>
              <div class="rb-ops">
                <button type="button" @click="openInWriter(item)">阅读</button>
                <template v-if="authStore.authenticated">
                  <button type="button" @click="restorePost(item)">还原</button>
                  <button type="button" class="del-btn" @click="hardDelete(item)">彻删</button>
                </template>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.rb-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #ece9d8;
}

.rb-banner {
  padding: 10px 12px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: linear-gradient(90deg, #e7f0fb 0%, #f5f3ea 100%);
  border-bottom: 1px solid #c5c2b8;
}

.rb-sub {
  font-size: 11px;
  color: #555;
}

.rb-refresh {
  margin-left: auto;
  min-width: 0;
}

.rb-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  background: #fff;
}

.rb-state {
  padding: 36px;
  text-align: center;
  color: #666;
}
.rb-state.err {
  color: #b91c1c;
}

.rb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.rb-table th {
  padding: 6px 10px;
  background: #f3f2eb;
  border-bottom: 1px solid #c5c2b8;
  text-align: left;
}

.rb-table td {
  padding: 8px 10px;
  border-bottom: 1px solid #f0efe9;
  vertical-align: middle;
}

.rb-table tr:hover td {
  background: #f4f8ff;
}

.rb-name-cell {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.rb-title {
  font-weight: 700;
  color: #111;
}

.rb-summary {
  margin-top: 2px;
  font-size: 11px;
  color: #666;
}

.rb-ops {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.rb-ops button {
  min-width: 0;
  padding: 2px 7px;
  font-size: 11px;
}

.del-btn {
  color: #b91c1c;
}
</style>
