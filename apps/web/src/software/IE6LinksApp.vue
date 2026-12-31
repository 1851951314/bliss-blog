<!--
  Internet Explorer 6（IE6LinksApp.vue）— 友链与书签收藏
  还原 IE6 顶部工具栏与伪地址栏，按分类展示数据库中的友情链接与书签收藏，点击新标签页打开。
-->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { api, type LinkItem } from '@/utils/api';

const links = ref<LinkItem[]>([]);
const loading = ref(false);
const errorMsg = ref('');
const addressText = ref('http://favorites.xp-web-os.local/links');
const selectedCategory = ref('全部');

const categories = computed(() => {
  const set = new Set<string>(links.value.map((l) => l.category || '友情链接'));
  return ['全部', ...Array.from(set)];
});

const groupedLinks = computed(() => {
  const map = new Map<string, LinkItem[]>();
  for (const item of links.value) {
    const cat = item.category || '友情链接';
    if (selectedCategory.value !== '全部' && cat !== selectedCategory.value) continue;
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat)!.push(item);
  }
  return Array.from(map.entries());
});

async function loadLinks(): Promise<void> {
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await api.getLinks();
    links.value = res.items;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载友链失败';
  } finally {
    loading.value = false;
  }
}

onMounted(() => void loadLinks());
</script>

<template>
  <div class="ie-root">
    <!-- IE6 菜单栏 -->
    <div class="ie-menubar">
      <span>文件(F)</span>
      <span>编辑(E)</span>
      <span>查看(V)</span>
      <span>收藏(A)</span>
      <span>工具(T)</span>
      <span>帮助(H)</span>
      <span class="ie-globe-badge">
        <XpIcon name="ie6" :size="18" />
      </span>
    </div>

    <!-- 工具栏 -->
    <div class="ie-toolbar">
      <button type="button" disabled>⬅ 后退</button>
      <button type="button" disabled>前进 ➡</button>
      <button type="button" @click="loadLinks">🔄 刷新</button>
      <button type="button" @click="selectedCategory = '全部'">🏠 主页</button>
      <span class="ie-tip">点击下方书签将在新标签页打开</span>
    </div>

    <!-- 伪地址栏 -->
    <div class="ie-address-bar">
      <label>地址(D)</label>
      <div class="ie-address-input">
        <XpIcon name="ie6" :size="14" />
        <input v-model="addressText" type="text" readonly />
      </div>
      <button type="button" @click="loadLinks">转到</button>
    </div>

    <!-- 分类筛选条 -->
    <div class="ie-cat-bar">
      <button
        v-for="cat in categories"
        :key="cat"
        type="button"
        :class="{ active: selectedCategory === cat }"
        @click="selectedCategory = cat"
      >
        {{ cat }}
      </button>
    </div>

    <!-- 收藏夹内容区 -->
    <div class="ie-viewport">
      <div class="ie-page-banner">
        <XpIcon name="ie6" :size="36" />
        <div>
          <h2>我的收藏夹与友情链接</h2>
          <p>精选值得收藏的个人博客、开源工具与复古互联网角落</p>
        </div>
      </div>

      <div v-if="loading" class="ie-state">正在连接远程主机...</div>
      <div v-else-if="errorMsg" class="ie-state err">{{ errorMsg }}</div>
      <div v-else-if="groupedLinks.length === 0" class="ie-state">暂无收藏链接</div>

      <section v-for="[cat, list] in groupedLinks" :key="cat" class="ie-cat-section">
        <h3 class="ie-cat-title">📁 {{ cat }}</h3>
        <div class="ie-links-grid">
          <a
            v-for="item in list"
            :key="item.id"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            class="ie-link-card"
            @mouseenter="addressText = item.url"
          >
            <div class="ie-link-head">
              <XpIcon name="ie6" :size="18" />
              <span class="ie-link-name">{{ item.title }}</span>
            </div>
            <div class="ie-link-url">{{ item.url }}</div>
            <div v-if="item.description" class="ie-link-desc">{{ item.description }}</div>
          </a>
        </div>
      </section>
    </div>

    <!-- IE6 状态栏 -->
    <div class="ie-statusbar">
      <span>完成 · 共 {{ links.length }} 条收藏</span>
      <span>🌐 Internet</span>
    </div>
  </div>
</template>

<style scoped>
.ie-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #ece9d8;
}

.ie-menubar {
  padding: 3px 8px;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  border-bottom: 1px solid #d0ccc0;
}

.ie-globe-badge {
  margin-left: auto;
}

.ie-toolbar {
  padding: 4px 8px;
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  border-bottom: 1px solid #d0ccc0;
}

.ie-toolbar button {
  min-width: 0;
  padding: 3px 8px;
}

.ie-tip {
  margin-left: auto;
  font-size: 11px;
  color: #555;
}

.ie-address-bar {
  padding: 4px 8px;
  display: flex;
  align-items: center;
  gap: 6px;
  border-bottom: 1px solid #c5c2b8;
}

.ie-address-input {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 6px;
  background: #fff;
  border: 1px solid #7f9db9;
}

.ie-address-input input {
  flex: 1;
  border: none;
  box-shadow: none;
  outline: none;
  background: transparent;
  font-size: 12px;
  padding: 3px 0;
}

.ie-cat-bar {
  padding: 4px 8px;
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  background: #e3e0d1;
  border-bottom: 1px solid #b5b2a6;
}

.ie-cat-bar button {
  min-width: 0;
  padding: 2px 9px;
}

.ie-cat-bar button.active {
  background: #c8dcf9;
  font-weight: 700;
}

.ie-viewport {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 22px;
  background: #ffffff;
}

.ie-page-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 12px;
  margin-bottom: 16px;
  border-bottom: 2px solid #2b7be0;
}

.ie-page-banner h2 {
  margin: 0;
  font-size: 18px;
  color: #0b4fa3;
}

.ie-page-banner p {
  margin: 3px 0 0;
  font-size: 12px;
  color: #555;
}

.ie-cat-section {
  margin-bottom: 20px;
}

.ie-cat-title {
  margin: 0 0 10px;
  font-size: 14px;
  color: #1e3a8a;
}

.ie-links-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
}

.ie-link-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  background: #f8fbff;
  text-decoration: none;
  color: #111;
  transition: border-color 0.15s, background 0.15s;
}

.ie-link-card:hover {
  border-color: #2563eb;
  background: #ebf4ff;
}

.ie-link-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ie-link-name {
  font-weight: 700;
  font-size: 13px;
  color: #1d4ed8;
}

.ie-link-url {
  font-size: 11px;
  color: #64748b;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ie-link-desc {
  font-size: 12px;
  color: #334155;
  line-height: 1.45;
}

.ie-state {
  padding: 32px;
  text-align: center;
  color: #666;
}
.ie-state.err {
  color: #b91c1c;
}

.ie-statusbar {
  padding: 3px 10px;
  display: flex;
  justify-content: space-between;
  border-top: 1px solid #c5c2b8;
  font-size: 11px;
  color: #444;
}
</style>
