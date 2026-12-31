<!--
  我的文档（ExplorerApp.vue）— 博客目录与搜索资源管理器
  还原 XP 资源管理器左侧蓝色任务面板（标签筛选、按月时间归档、关键词实时搜索）
  与右侧文件列表（图标 / 详情双视图切换，按时间/浏览量/标题排序）。
-->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { useWindowStore } from '@/os/windowStore';
import { useAuthStore } from '@/stores/authStore';
import { api, type MonthStat, type PostItem, type TagStat } from '@/utils/api';

const windowStore = useWindowStore();
const authStore = useAuthStore();

const posts = ref<PostItem[]>([]);
const tags = ref<TagStat[]>([]);
const months = ref<MonthStat[]>([]);
const loading = ref(false);
const errorMsg = ref('');

const searchQuery = ref('');
const selectedTag = ref('');
const selectedMonth = ref('');
const sortBy = ref<'newest' | 'oldest' | 'views' | 'title'>('newest');
const viewMode = ref<'icons' | 'details'>('details');
const selectedPostId = ref<number | null>(null);

const addressPath = computed(() => {
  const parts = ['我的文档', '博客文章'];
  if (selectedTag.value) parts.push(`标签：${selectedTag.value}`);
  if (selectedMonth.value) parts.push(`归档：${selectedMonth.value}`);
  return parts.join('\\');
});

async function fetchPosts(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await api.getPosts({
      status: 'published',
      tag: selectedTag.value || undefined,
      month: selectedMonth.value || undefined,
      q: searchQuery.value.trim() || undefined,
      sort: sortBy.value
    });
    posts.value = res.items;
    tags.value = res.tags;
    months.value = res.months;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载文章目录失败';
  } finally {
    loading.value = false;
  }
}

function selectTag(tag: string): void {
  selectedTag.value = selectedTag.value === tag ? '' : tag;
  void fetchPosts();
}

function selectMonth(month: string): void {
  selectedMonth.value = selectedMonth.value === month ? '' : month;
  void fetchPosts();
}

function clearFilters(): void {
  selectedTag.value = '';
  selectedMonth.value = '';
  searchQuery.value = '';
  void fetchPosts();
}

function openPost(post: PostItem): void {
  windowStore.openApp('writer', {
    title: `写字板 - ${post.title}`,
    props: { slug: post.slug }
  });
}

function onRowClick(post: PostItem): void {
  selectedPostId.value = post.id;
  if (windowStore.isMobile) {
    openPost(post);
  }
}

function createNewPost(): void {
  windowStore.openApp('writer', {
    title: '写字板 - 新建文章',
    forceNew: true,
    props: { isNew: true, initialEdit: true }
  });
}

function formatDate(iso: string): string {
  return iso.slice(0, 10);
}

let searchTimer: number | null = null;
watch(searchQuery, () => {
  if (searchTimer) window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void fetchPosts(), 220);
});

watch(sortBy, () => void fetchPosts());
watch(() => windowStore.desktopRefreshTick, () => void fetchPosts());

onMounted(() => void fetchPosts());
</script>

<template>
  <div class="explorer-root">
    <!-- 工具栏与地址栏 -->
    <div class="explorer-toolbar">
      <div class="explorer-toolbar-group">
        <button type="button" @click="clearFilters" title="显示全部文章">全部</button>
        <button type="button" @click="fetchPosts" title="刷新列表">刷新</button>
        <button v-if="authStore.authenticated" type="button" @click="createNewPost">
          新建文章
        </button>
      </div>
      <div class="explorer-toolbar-group">
        <label class="explorer-inline-label">排序:</label>
        <select v-model="sortBy">
          <option value="newest">最新发布</option>
          <option value="oldest">最早发布</option>
          <option value="views">浏览最多</option>
          <option value="title">标题名称</option>
        </select>
        <button
          type="button"
          :class="{ active: viewMode === 'icons' }"
          @click="viewMode = 'icons'"
        >
          图标
        </button>
        <button
          type="button"
          :class="{ active: viewMode === 'details' }"
          @click="viewMode = 'details'"
        >
          详情
        </button>
      </div>
    </div>

    <div class="explorer-address">
      <span class="explorer-address-label">地址(D)</span>
      <div class="explorer-address-box">
        <XpIcon name="folder" :size="14" />
        <span>{{ addressPath }}</span>
      </div>
    </div>

    <!-- 主体：左侧蓝色任务面板 + 右侧文件区 -->
    <div class="explorer-main">
      <aside class="explorer-sidebar">
        <!-- 搜索卡片 -->
        <div class="xp-task-card">
          <div class="xp-task-card-head">关键词搜索</div>
          <div class="xp-task-card-body">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="输入标题 / 内容 / 标签..."
              class="explorer-search-input"
            />
          </div>
        </div>

        <!-- 标签筛选卡片 -->
        <div class="xp-task-card">
          <div class="xp-task-card-head">按标签筛选</div>
          <div class="xp-task-card-body xp-task-links">
            <button
              type="button"
              class="xp-task-link"
              :class="{ active: !selectedTag }"
              @click="selectedTag = ''; fetchPosts()"
            >
              全部标签
            </button>
            <button
              v-for="tag in tags"
              :key="tag.name"
              type="button"
              class="xp-task-link"
              :class="{ active: selectedTag === tag.name }"
              @click="selectTag(tag.name)"
            >
              # {{ tag.name }} ({{ tag.count }})
            </button>
            <span v-if="tags.length === 0" class="muted">暂无标签</span>
          </div>
        </div>

        <!-- 时间归档卡片 -->
        <div class="xp-task-card">
          <div class="xp-task-card-head">时间归档</div>
          <div class="xp-task-card-body xp-task-links">
            <button
              type="button"
              class="xp-task-link"
              :class="{ active: !selectedMonth }"
              @click="selectedMonth = ''; fetchPosts()"
            >
              全部月份
            </button>
            <button
              v-for="m in months"
              :key="m.month"
              type="button"
              class="xp-task-link"
              :class="{ active: selectedMonth === m.month }"
              @click="selectMonth(m.month)"
            >
              {{ m.month }} ({{ m.count }})
            </button>
          </div>
        </div>
      </aside>

      <!-- 右侧文件列表 -->
      <section class="explorer-content">
        <div v-if="loading" class="explorer-state">正在读取目录...</div>
        <div v-else-if="errorMsg" class="explorer-state error">{{ errorMsg }}</div>
        <div v-else-if="posts.length === 0" class="explorer-state">未找到匹配的文章</div>

        <!-- 详情视图 -->
        <table v-else-if="viewMode === 'details'" class="explorer-table">
          <thead>
            <tr>
              <th>标题</th>
              <th style="width: 150px">标签</th>
              <th style="width: 96px">发布日期</th>
              <th style="width: 72px; text-align: right">浏览</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="post in posts"
              :key="post.id"
              :class="{ selected: selectedPostId === post.id }"
              @click="onRowClick(post)"
              @dblclick="openPost(post)"
            >
              <td>
                <div class="file-name-cell">
                  <XpIcon name="writer" :size="18" />
                  <span class="file-title">{{ post.title }}</span>
                </div>
              </td>
              <td>
                <span v-for="t in post.tags.slice(0, 3)" :key="t" class="tag-pill">{{ t }}</span>
              </td>
              <td>{{ formatDate(post.created_at) }}</td>
              <td style="text-align: right">{{ post.views }}</td>
            </tr>
          </tbody>
        </table>

        <!-- 图标视图 -->
        <div v-else class="explorer-icon-grid">
          <button
            v-for="post in posts"
            :key="post.id"
            type="button"
            class="explorer-file-card"
            :class="{ selected: selectedPostId === post.id }"
            @click="onRowClick(post)"
            @dblclick="openPost(post)"
          >
            <XpIcon name="writer" :size="38" />
            <span class="file-card-title">{{ post.title }}</span>
            <span class="file-card-meta">{{ formatDate(post.created_at) }} · {{ post.views }} 阅读</span>
          </button>
        </div>
      </section>
    </div>

    <!-- 状态栏 -->
    <div class="explorer-statusbar">
      <span>共 {{ posts.length }} 篇文档</span>
      <span>提示：双击文章可在「写字板」中阅读</span>
    </div>
  </div>
</template>

<style scoped>
.explorer-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #ece9d8;
}

.explorer-toolbar {
  padding: 5px 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  border-bottom: 1px solid #d0ccc0;
}

.explorer-toolbar-group {
  display: flex;
  align-items: center;
  gap: 5px;
}

.explorer-toolbar button.active {
  background: #c8dcf9;
  border-color: #316ac5;
  font-weight: 700;
}

.explorer-inline-label {
  font-size: 12px;
}

.explorer-address {
  padding: 4px 8px;
  display: flex;
  align-items: center;
  gap: 6px;
  border-bottom: 1px solid #c5c2b8;
}

.explorer-address-label {
  font-size: 12px;
  color: #444;
  flex-shrink: 0;
}

.explorer-address-box {
  flex: 1;
  min-width: 0;
  height: 22px;
  padding: 0 6px;
  background: #fff;
  border: 1px solid #7f9db9;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.explorer-main {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.explorer-sidebar {
  width: 196px;
  flex-shrink: 0;
  padding: 10px 8px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: linear-gradient(180deg, #7aa1e6 0%, #6375d6 100%);
}

.xp-task-card {
  border-radius: 4px 4px 0 0;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16);
}

.xp-task-card-head {
  padding: 5px 9px;
  background: linear-gradient(90deg, #ffffff 0%, #c6d3f7 100%);
  color: #215dc6;
  font-weight: 700;
  font-size: 12px;
}

.xp-task-card-body {
  padding: 8px;
  background: #d6dff7;
}

.explorer-search-input {
  width: 100%;
  box-sizing: border-box;
}

.xp-task-links {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.xp-task-link {
  padding: 3px 6px;
  min-width: 0;
  border: none;
  background: transparent;
  box-shadow: none;
  text-align: left;
  font-size: 12px;
  color: #215dc6;
  cursor: pointer;
  border-radius: 2px;
}

.xp-task-link:hover {
  text-decoration: underline;
  color: #0e3f9e;
}

.xp-task-link.active {
  background: #316ac5;
  color: #fff;
  font-weight: 700;
}

.explorer-content {
  flex: 1;
  min-width: 0;
  overflow: auto;
  background: #ffffff;
}

.explorer-state {
  padding: 28px;
  text-align: center;
  color: #666;
}
.explorer-state.error {
  color: #b91c1c;
}

.explorer-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.explorer-table th {
  position: sticky;
  top: 0;
  padding: 6px 10px;
  background: #f3f2eb;
  border-bottom: 1px solid #c5c2b8;
  border-right: 1px solid #e0ddd3;
  text-align: left;
  font-weight: 600;
  color: #333;
}

.explorer-table td {
  padding: 7px 10px;
  border-bottom: 1px solid #f0efe9;
  cursor: pointer;
}

.explorer-table tr:hover td {
  background: #eef5ff;
}

.explorer-table tr.selected td {
  background: #316ac5;
  color: #fff;
}

.explorer-table tr.selected .tag-pill {
  background: rgba(255, 255, 255, 0.22);
  color: #fff;
  border-color: rgba(255, 255, 255, 0.4);
}

.file-name-cell {
  display: flex;
  align-items: center;
  gap: 7px;
}

.file-title {
  font-weight: 600;
}

.tag-pill {
  display: inline-block;
  margin-right: 4px;
  padding: 1px 5px;
  border-radius: 3px;
  background: #eef2ff;
  border: 1px solid #c7d2fe;
  color: #3730a3;
  font-size: 11px;
}

.explorer-icon-grid {
  padding: 14px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
  gap: 10px;
}

.explorer-file-card {
  padding: 10px 8px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  box-shadow: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  text-align: center;
}

.explorer-file-card:hover {
  background: #eef5ff;
  border-color: #b7d2f7;
}

.explorer-file-card.selected {
  background: #d8e8ff;
  border-color: #316ac5;
}

.file-card-title {
  font-size: 12px;
  font-weight: 600;
  color: #111;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.file-card-meta {
  font-size: 11px;
  color: #666;
}

.explorer-statusbar {
  padding: 3px 10px;
  display: flex;
  justify-content: space-between;
  border-top: 1px solid #c5c2b8;
  font-size: 11px;
  color: #444;
  background: #ece9d8;
}

.muted {
  color: #556;
  font-size: 11px;
}

@media (max-width: 767px) {
  .explorer-main {
    flex-direction: column;
  }
  .explorer-sidebar {
    width: 100%;
    max-height: 160px;
  }
}
</style>
