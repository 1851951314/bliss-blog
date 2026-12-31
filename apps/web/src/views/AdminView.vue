<!--
  独立高效现代后台（AdminView.vue — 路由 /admin）
  完全跳过 XP 桌面外壳，提供干净、响应式、高效率的全屏管理页面：
   - 文章 / 草稿 / 回收站管理（Markdown 左右分屏写作 + 拖贴上传图片）
   - 千千静听歌单管理（增删改与 .lrc 歌词编辑）
   - IE6 友链管理（分类增删改与排序）
   - MSN 留言管理（站长直接回复与审核删除）
   - 涂鸦画廊审核（缩略图浏览与删除）
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/authStore';
import {
  api,
  type LinkItem,
  type MsnMessage,
  type PaintingItem,
  type PostComment,
  type PostItem,
  type PostStatus,
  type TrackItem,
  type VideoItem,
  type VideoSourceType
} from '@/utils/api';
import { renderMarkdownWithToc } from '@/utils/markdown';

type TabId = 'posts' | 'comments' | 'tracks' | 'videos' | 'links' | 'messages' | 'paintings';

const router = useRouter();
const authStore = useAuthStore();

// 登录表单
const loginUser = ref('admin');
const loginPass = ref('');
const loginErr = ref('');
const loginLoading = ref(false);

// 全局状态
const activeTab = ref<TabId>('posts');
const notice = ref('');
const errBanner = ref('');

function showNotice(msg: string): void {
  notice.value = msg;
  errBanner.value = '';
  window.setTimeout(() => {
    if (notice.value === msg) notice.value = '';
  }, 3000);
}

function showError(err: unknown): void {
  errBanner.value = err instanceof Error ? err.message : '操作失败';
}

// === 1. 文章管理 ===
const posts = ref<PostItem[]>([]);
const postFilter = ref<'all' | PostStatus>('all');
const editingPost = ref<PostItem | null>(null);
const isCreatingPost = ref(false);
const postForm = ref({
  title: '',
  slug: '',
  tags: '',
  summary: '',
  status: 'published' as PostStatus,
  content_md: ''
});
const postEditorRef = ref<HTMLTextAreaElement | null>(null);
const postUploading = ref(false);

const filteredPosts = computed(() => {
  if (postFilter.value === 'all') return posts.value;
  return posts.value.filter((p) => p.status === postFilter.value);
});

const postPreviewHtml = computed(() => renderMarkdownWithToc(postForm.value.content_md).html);

async function loadPosts(): Promise<void> {
  const res = await api.getPosts({ status: 'all', includeContent: true, sort: 'newest' });
  posts.value = res.items;
}

function startNewPost(): void {
  editingPost.value = null;
  isCreatingPost.value = true;
  postForm.value = {
    title: '',
    slug: '',
    tags: '',
    summary: '',
    status: 'published',
    content_md: '# 新文章标题\n\n开始写作……\n'
  };
}

function startEditPost(p: PostItem): void {
  isCreatingPost.value = false;
  editingPost.value = p;
  postForm.value = {
    title: p.title,
    slug: p.slug,
    tags: p.tags.join(', '),
    summary: p.summary,
    status: p.status,
    content_md: p.content_md || ''
  };
}

function closePostEditor(): void {
  editingPost.value = null;
  isCreatingPost.value = false;
}

async function savePost(): Promise<void> {
  if (!postForm.value.title.trim()) {
    errBanner.value = '文章标题不能为空';
    return;
  }
  try {
    if (editingPost.value) {
      await api.updatePost(editingPost.value.id, { ...postForm.value });
      showNotice('文章已更新');
    } else {
      await api.createPost({ ...postForm.value });
      showNotice('新文章已创建');
    }
    closePostEditor();
    await loadPosts();
  } catch (err) {
    showError(err);
  }
}

async function removePost(p: PostItem, hard = false): Promise<void> {
  const tip = hard
    ? `确定彻底物理删除「${p.title}」吗？此操作不可撤销。`
    : `确定将「${p.title}」移入回收站吗？`;
  if (!window.confirm(tip)) return;
  try {
    await api.deletePost(p.id, hard);
    showNotice(hard ? '已彻底删除' : '已移入回收站');
    await loadPosts();
  } catch (err) {
    showError(err);
  }
}

async function restorePost(p: PostItem): Promise<void> {
  try {
    await api.updatePost(p.id, { status: 'published' });
    showNotice('文章已恢复发布');
    await loadPosts();
  } catch (err) {
    showError(err);
  }
}

async function uploadEditorImage(file: File): Promise<void> {
  if (!file.type.startsWith('image/')) return;
  postUploading.value = true;
  try {
    const res = await api.uploadBlogImage(file);
    const snippet = `\n![${file.name}](${res.url})\n`;
    const el = postEditorRef.value;
    if (el) {
      const s = el.selectionStart;
      const e = el.selectionEnd;
      postForm.value.content_md =
        postForm.value.content_md.slice(0, s) + snippet + postForm.value.content_md.slice(e);
    } else {
      postForm.value.content_md += snippet;
    }
    showNotice('图片上传成功，已插入 Markdown');
  } catch (err) {
    showError(err);
  } finally {
    postUploading.value = false;
  }
}

function onAdminDrop(e: DragEvent): void {
  const f = Array.from(e.dataTransfer?.files || []).find((x) => x.type.startsWith('image/'));
  if (!f) return;
  e.preventDefault();
  void uploadEditorImage(f);
}

function onAdminPaste(e: ClipboardEvent): void {
  for (const item of Array.from(e.clipboardData?.items || [])) {
    if (item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) {
        e.preventDefault();
        void uploadEditorImage(f);
        return;
      }
    }
  }
}

// === 2. 千千静听歌单 ===
const tracks = ref<TrackItem[]>([]);
const editingTrackId = ref<number | null>(null);
const trackForm = ref({ title: '', artist: '', audio_url: '', lrc_content: '', sort_order: 0 });

async function loadTracks(): Promise<void> {
  tracks.value = (await api.getTracks()).items;
}

function resetTrackForm(): void {
  editingTrackId.value = null;
  trackForm.value = { title: '', artist: '', audio_url: '', lrc_content: '', sort_order: 0 };
}

function editTrack(t: TrackItem): void {
  editingTrackId.value = t.id;
  trackForm.value = {
    title: t.title,
    artist: t.artist,
    audio_url: t.audio_url,
    lrc_content: t.lrc_content,
    sort_order: t.sort_order
  };
}

async function saveTrack(): Promise<void> {
  try {
    if (editingTrackId.value) {
      await api.updateTrack(editingTrackId.value, trackForm.value);
      showNotice('曲目已更新');
    } else {
      await api.createTrack(trackForm.value);
      showNotice('曲目已添加');
    }
    resetTrackForm();
    await loadTracks();
  } catch (err) {
    showError(err);
  }
}

async function deleteTrack(id: number): Promise<void> {
  if (!window.confirm('确定删除这首曲目吗？')) return;
  try {
    await api.deleteTrack(id);
    showNotice('曲目已删除');
    await loadTracks();
  } catch (err) {
    showError(err);
  }
}

// === 3. IE6 友链 ===
const links = ref<LinkItem[]>([]);
const editingLinkId = ref<number | null>(null);
const linkForm = ref({ title: '', url: '', description: '', category: '友情链接', sort_order: 0 });

async function loadLinks(): Promise<void> {
  links.value = (await api.getLinks()).items;
}

function resetLinkForm(): void {
  editingLinkId.value = null;
  linkForm.value = { title: '', url: '', description: '', category: '友情链接', sort_order: 0 };
}

function editLink(l: LinkItem): void {
  editingLinkId.value = l.id;
  linkForm.value = {
    title: l.title,
    url: l.url,
    description: l.description,
    category: l.category,
    sort_order: l.sort_order
  };
}

async function saveLink(): Promise<void> {
  try {
    if (editingLinkId.value) {
      await api.updateLink(editingLinkId.value, linkForm.value);
      showNotice('友链已更新');
    } else {
      await api.createLink(linkForm.value);
      showNotice('友链已添加');
    }
    resetLinkForm();
    await loadLinks();
  } catch (err) {
    showError(err);
  }
}

async function deleteLink(id: number): Promise<void> {
  if (!window.confirm('确定删除这条友链吗？')) return;
  try {
    await api.deleteLink(id);
    showNotice('友链已删除');
    await loadLinks();
  } catch (err) {
    showError(err);
  }
}

// === 4. MSN 留言 ===
const messages = ref<MsnMessage[]>([]);
const adminReply = ref('');

async function loadMessages(): Promise<void> {
  messages.value = (await api.getMsnMessages()).items;
}

async function sendAdminReply(): Promise<void> {
  if (!adminReply.value.trim()) return;
  try {
    await api.sendMsnMessage({
      nickname: authStore.username || '站长',
      avatar_id: 'msn-blue',
      content: adminReply.value.trim()
    });
    adminReply.value = '';
    showNotice('已以站长身份发送回复');
    await loadMessages();
  } catch (err) {
    showError(err);
  }
}

async function deleteMessage(id: number): Promise<void> {
  if (!window.confirm('确定删除这条留言吗？')) return;
  try {
    await api.deleteMsnMessage(id);
    showNotice('留言已删除');
    await loadMessages();
  } catch (err) {
    showError(err);
  }
}

// === 5. 涂鸦画廊审核 ===
const paintings = ref<PaintingItem[]>([]);

async function loadPaintings(): Promise<void> {
  paintings.value = (await api.getPaintings()).items;
}

async function deletePainting(id: number): Promise<void> {
  if (!window.confirm('确定删除这幅涂鸦及其图片文件吗？')) return;
  try {
    await api.deletePainting(id);
    showNotice('涂鸦已删除');
    await loadPaintings();
  } catch (err) {
    showError(err);
  }
}

// === 6. 文章评论审核 ===
const allComments = ref<PostComment[]>([]);

async function loadComments(): Promise<void> {
  allComments.value = (await api.getAllComments()).items;
}

async function deletePostComment(id: number): Promise<void> {
  if (!window.confirm('确定删除这条文章评论吗？')) return;
  try {
    await api.deleteComment(id);
    showNotice('评论已删除');
    await loadComments();
  } catch (err) {
    showError(err);
  }
}

// === 7. 暴风影音片单 ===
const videos = ref<VideoItem[]>([]);
const editingVideoId = ref<number | null>(null);
const videoForm = ref({
  title: '',
  source_type: 'bilibili' as VideoSourceType,
  video_url: '',
  description: '',
  sort_order: 0
});

async function loadVideos(): Promise<void> {
  videos.value = (await api.getVideos()).items;
}

function resetVideoForm(): void {
  editingVideoId.value = null;
  videoForm.value = { title: '', source_type: 'bilibili', video_url: '', description: '', sort_order: 0 };
}

function editVideo(v: VideoItem): void {
  editingVideoId.value = v.id;
  videoForm.value = {
    title: v.title,
    source_type: v.source_type,
    video_url: v.video_url,
    description: v.description,
    sort_order: v.sort_order
  };
}

async function saveVideo(): Promise<void> {
  try {
    if (editingVideoId.value) {
      await api.updateVideo(editingVideoId.value, videoForm.value);
      showNotice('视频已更新');
    } else {
      await api.createVideo(videoForm.value);
      showNotice('视频已添加');
    }
    resetVideoForm();
    await loadVideos();
  } catch (err) {
    showError(err);
  }
}

async function deleteVideo(id: number): Promise<void> {
  if (!window.confirm('确定删除这条视频吗？')) return;
  try {
    await api.deleteVideo(id);
    showNotice('视频已删除');
    await loadVideos();
  } catch (err) {
    showError(err);
  }
}

async function loadAllData(): Promise<void> {
  try {
    await Promise.all([
      loadPosts(),
      loadComments(),
      loadTracks(),
      loadVideos(),
      loadLinks(),
      loadMessages(),
      loadPaintings()
    ]);
  } catch (err) {
    showError(err);
  }
}

async function handleLogin(): Promise<void> {
  loginErr.value = '';
  loginLoading.value = true;
  try {
    await authStore.login(loginUser.value.trim(), loginPass.value);
    loginPass.value = '';
    await loadAllData();
  } catch (err) {
    loginErr.value = err instanceof Error ? err.message : '登录失败';
  } finally {
    loginLoading.value = false;
  }
}

async function handleLogout(): Promise<void> {
  await authStore.logout();
}

onMounted(async () => {
  document.body.classList.add('admin-mode');
  await authStore.fetchMe();
  if (authStore.authenticated) {
    await loadAllData();
  }
});

onBeforeUnmount(() => {
  document.body.classList.remove('admin-mode');
});
</script>

<template>
  <div class="admin-shell">
    <!-- 未登录态：干净的现代登录卡片 -->
    <div v-if="!authStore.authenticated" class="admin-login-page">
      <form class="admin-login-card" @submit.prevent="handleLogin">
        <h1>XP Web OS 后台管理</h1>
        <p class="subtitle">请使用管理员账号登录后管理文章、歌单、友链与留言。</p>

        <label class="admin-field">
          <span>用户名</span>
          <input v-model="loginUser" type="text" autocomplete="username" />
        </label>
        <label class="admin-field">
          <span>密码</span>
          <input v-model="loginPass" type="password" autocomplete="current-password" placeholder="请输入密码" />
        </label>

        <div v-if="loginErr" class="admin-alert error">{{ loginErr }}</div>

        <button type="submit" class="btn-primary full" :disabled="loginLoading">
          {{ loginLoading ? '登录中...' : '登录后台' }}
        </button>
        <button type="button" class="btn-ghost full" @click="router.push('/')">返回 XP 桌面</button>
      </form>
    </div>

    <!-- 已登录态：现代化全屏工作台 -->
    <div v-else class="admin-layout">
      <aside class="admin-sidebar">
        <div class="admin-brand">
          <span class="brand-dot" />
          <strong>XP Web OS Admin</strong>
        </div>

        <nav class="admin-nav">
          <button type="button" :class="{ active: activeTab === 'posts' }" @click="activeTab = 'posts'">
            📝 文章与回收站 ({{ posts.length }})
          </button>
          <button type="button" :class="{ active: activeTab === 'comments' }" @click="activeTab = 'comments'">
            🗒 文章评论 ({{ allComments.length }})
          </button>
          <button type="button" :class="{ active: activeTab === 'tracks' }" @click="activeTab = 'tracks'">
            🎵 千千静听歌单 ({{ tracks.length }})
          </button>
          <button type="button" :class="{ active: activeTab === 'videos' }" @click="activeTab = 'videos'">
            🎬 暴风影音片单 ({{ videos.length }})
          </button>
          <button type="button" :class="{ active: activeTab === 'links' }" @click="activeTab = 'links'">
            🌐 IE6 友链 ({{ links.length }})
          </button>
          <button type="button" :class="{ active: activeTab === 'messages' }" @click="activeTab = 'messages'">
            💬 MSN 留言 ({{ messages.length }})
          </button>
          <button type="button" :class="{ active: activeTab === 'paintings' }" @click="activeTab = 'paintings'">
            🎨 涂鸦审核 ({{ paintings.length }})
          </button>
        </nav>

        <div class="admin-sidebar-footer">
          <div class="admin-user">已登录：{{ authStore.username }}</div>
          <button type="button" class="btn-ghost full" @click="router.push('/')">返回 XP 桌面</button>
          <button type="button" class="btn-ghost full" @click="handleLogout">退出登录</button>
        </div>
      </aside>

      <main class="admin-main">
        <div v-if="notice" class="admin-alert ok">{{ notice }}</div>
        <div v-if="errBanner" class="admin-alert error">{{ errBanner }}</div>

        <!-- Tab 1: 文章与回收站 -->
        <section v-if="activeTab === 'posts'" class="admin-section">
          <template v-if="editingPost || isCreatingPost">
            <div class="section-head">
              <h2>{{ editingPost ? '编辑文章' : '新建文章' }}</h2>
              <div class="head-actions">
                <span class="muted">{{ postUploading ? '正在上传图片...' : '支持拖拽 / 粘贴图片上传' }}</span>
                <button type="button" class="btn-ghost" @click="closePostEditor">返回列表</button>
                <button type="button" class="btn-primary" @click="savePost">保存文章</button>
              </div>
            </div>

            <div class="post-meta-grid">
              <input v-model="postForm.title" type="text" placeholder="文章标题" />
              <input v-model="postForm.slug" type="text" placeholder="Slug（留空自动生成）" />
              <input v-model="postForm.tags" type="text" placeholder="标签，逗号分隔" />
              <select v-model="postForm.status">
                <option value="published">已发布</option>
                <option value="draft">草稿</option>
                <option value="trash">回收站</option>
              </select>
            </div>
            <input v-model="postForm.summary" type="text" placeholder="文章摘要（可选）" class="summary-input" />

            <div class="admin-split-editor">
              <textarea
                ref="postEditorRef"
                v-model="postForm.content_md"
                placeholder="输入 Markdown 内容，可直接拖入或粘贴图片..."
                @drop="onAdminDrop"
                @dragover.prevent
                @paste="onAdminPaste"
              />
              <div class="admin-preview writer-markdown-body" v-html="postPreviewHtml" />
            </div>
          </template>

          <template v-else>
            <div class="section-head">
              <h2>文章与回收站管理</h2>
              <div class="head-actions">
                <select v-model="postFilter">
                  <option value="all">全部状态</option>
                  <option value="published">已发布</option>
                  <option value="draft">草稿</option>
                  <option value="trash">回收站</option>
                </select>
                <button type="button" class="btn-primary" @click="startNewPost">+ 新建文章</button>
              </div>
            </div>

            <div class="admin-card">
              <table class="admin-table">
                <thead>
                  <tr>
                    <th>标题</th>
                    <th>状态</th>
                    <th>浏览</th>
                    <th>更新日期</th>
                    <th style="width: 210px">操作</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="p in filteredPosts" :key="p.id">
                    <td>
                      <div class="row-title">{{ p.title }}</div>
                      <div class="row-sub">/post/{{ p.slug }}</div>
                    </td>
                    <td>
                      <span class="badge" :class="p.status">{{
                        p.status === 'published' ? '已发布' : p.status === 'draft' ? '草稿' : '回收站'
                      }}</span>
                    </td>
                    <td>{{ p.views }}</td>
                    <td>{{ p.updated_at.slice(0, 10) }}</td>
                    <td>
                      <div class="row-ops">
                        <button type="button" class="btn-sm" @click="startEditPost(p)">编辑</button>
                        <button
                          v-if="p.status === 'trash'"
                          type="button"
                          class="btn-sm"
                          @click="restorePost(p)"
                        >
                          恢复
                        </button>
                        <button
                          type="button"
                          class="btn-sm danger"
                          @click="removePost(p, p.status === 'trash')"
                        >
                          {{ p.status === 'trash' ? '彻底删除' : '回收站' }}
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </section>

        <!-- Tab 2: 千千静听歌单 -->
        <section v-if="activeTab === 'tracks'" class="admin-section">
          <div class="section-head"><h2>千千静听歌单管理</h2></div>
          <div class="admin-card form-card">
            <div class="form-row-2">
              <input v-model="trackForm.title" type="text" placeholder="曲目标题" />
              <input v-model="trackForm.artist" type="text" placeholder="艺术家" />
            </div>
            <div class="form-row-2">
              <input v-model="trackForm.audio_url" type="text" placeholder="音频 URL（支持对象存储直链或 /uploads/...）" />
              <input v-model.number="trackForm.sort_order" type="number" placeholder="排序权重（越小越靠前）" />
            </div>
            <textarea v-model="trackForm.lrc_content" rows="4" placeholder="[00:00.00] 粘贴 .lrc 同步歌词..." />
            <div class="head-actions">
              <button v-if="editingTrackId" type="button" class="btn-ghost" @click="resetTrackForm">取消编辑</button>
              <button type="button" class="btn-primary" @click="saveTrack">
                {{ editingTrackId ? '更新曲目' : '添加曲目' }}
              </button>
            </div>
          </div>

          <div class="admin-card">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>排序</th>
                  <th>标题 / 艺术家</th>
                  <th>音频地址</th>
                  <th style="width: 140px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in tracks" :key="t.id">
                  <td>{{ t.sort_order }}</td>
                  <td>
                    <div class="row-title">{{ t.title }}</div>
                    <div class="row-sub">{{ t.artist }}</div>
                  </td>
                  <td class="ellipsis">{{ t.audio_url }}</td>
                  <td>
                    <div class="row-ops">
                      <button type="button" class="btn-sm" @click="editTrack(t)">编辑</button>
                      <button type="button" class="btn-sm danger" @click="deleteTrack(t.id)">删除</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Tab 3: IE6 友链 -->
        <section v-if="activeTab === 'links'" class="admin-section">
          <div class="section-head"><h2>IE6 友链与书签管理</h2></div>
          <div class="admin-card form-card">
            <div class="form-row-2">
              <input v-model="linkForm.title" type="text" placeholder="站点名称" />
              <input v-model="linkForm.url" type="url" placeholder="https://example.com" />
            </div>
            <div class="form-row-3">
              <input v-model="linkForm.category" type="text" placeholder="分类（如 友情链接 / 技术收藏）" />
              <input v-model="linkForm.description" type="text" placeholder="站点简介" />
              <input v-model.number="linkForm.sort_order" type="number" placeholder="排序" />
            </div>
            <div class="head-actions">
              <button v-if="editingLinkId" type="button" class="btn-ghost" @click="resetLinkForm">取消编辑</button>
              <button type="button" class="btn-primary" @click="saveLink">
                {{ editingLinkId ? '更新友链' : '添加友链' }}
              </button>
            </div>
          </div>

          <div class="admin-card">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>名称</th>
                  <th>分类</th>
                  <th>地址</th>
                  <th style="width: 140px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="l in links" :key="l.id">
                  <td>
                    <div class="row-title">{{ l.title }}</div>
                    <div class="row-sub">{{ l.description }}</div>
                  </td>
                  <td>{{ l.category }}</td>
                  <td class="ellipsis">{{ l.url }}</td>
                  <td>
                    <div class="row-ops">
                      <button type="button" class="btn-sm" @click="editLink(l)">编辑</button>
                      <button type="button" class="btn-sm danger" @click="deleteLink(l.id)">删除</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Tab 4: MSN 留言管理 -->
        <section v-if="activeTab === 'messages'" class="admin-section">
          <div class="section-head"><h2>MSN 留言板管理</h2></div>
          <div class="admin-card form-card">
            <div class="reply-row">
              <input
                v-model="adminReply"
                type="text"
                placeholder="以站长徽章身份快速回复一条 MSN 留言..."
                @keydown.enter.prevent="sendAdminReply"
              />
              <button type="button" class="btn-primary" @click="sendAdminReply">发送回复</button>
            </div>
          </div>

          <div class="admin-card">
            <table class="admin-table">
              <thead>
                <tr>
                  <th style="width: 140px">昵称</th>
                  <th>内容</th>
                  <th style="width: 150px">时间</th>
                  <th style="width: 80px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="m in messages" :key="m.id">
                  <td>
                    {{ m.nickname }}
                    <span v-if="m.is_admin" class="badge admin">站长</span>
                  </td>
                  <td>{{ m.content }}</td>
                  <td>{{ m.created_at.slice(0, 16).replace('T', ' ') }}</td>
                  <td>
                    <button type="button" class="btn-sm danger" @click="deleteMessage(m.id)">删除</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Tab 5: 涂鸦审核 -->
        <section v-if="activeTab === 'paintings'" class="admin-section">
          <div class="section-head"><h2>访客涂鸦画廊审核</h2></div>
          <div v-if="paintings.length === 0" class="admin-card" style="padding: 28px; text-align: center; color: #64748b">
            暂无访客涂鸦作品
          </div>
          <div v-else class="admin-paint-grid">
            <article v-for="p in paintings" :key="p.id" class="admin-paint-card">
              <img :src="p.image_url" :alt="p.title" />
              <div class="paint-card-body">
                <div>
                  <div class="row-title">{{ p.title }}</div>
                  <div class="row-sub">{{ p.author }} · {{ p.created_at.slice(0, 10) }}</div>
                </div>
                <button type="button" class="btn-sm danger" @click="deletePainting(p.id)">删除</button>
              </div>
            </article>
          </div>
        </section>

        <!-- Tab 6: 文章评论审核 -->
        <section v-if="activeTab === 'comments'" class="admin-section">
          <div class="section-head"><h2>文章评论审核</h2></div>
          <div class="admin-card">
            <table class="admin-table">
              <thead>
                <tr>
                  <th style="width: 140px">评论者</th>
                  <th>所属文章 / 内容</th>
                  <th style="width: 150px">时间</th>
                  <th style="width: 80px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="allComments.length === 0">
                  <td colspan="4" style="text-align: center; color: #64748b; padding: 20px">暂无评论</td>
                </tr>
                <tr v-for="c in allComments" :key="c.id">
                  <td>
                    {{ c.nickname }}
                    <span v-if="c.is_admin" class="badge admin">站长</span>
                  </td>
                  <td>
                    <div class="row-sub">《{{ c.post_title || `#${c.post_id}` }}》</div>
                    <div>{{ c.content }}</div>
                  </td>
                  <td>{{ c.created_at.slice(0, 16).replace('T', ' ') }}</td>
                  <td>
                    <button type="button" class="btn-sm danger" @click="deletePostComment(c.id)">删除</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Tab 7: 暴风影音片单 -->
        <section v-if="activeTab === 'videos'" class="admin-section">
          <div class="section-head"><h2>暴风影音片单管理</h2></div>
          <div class="admin-card form-card">
            <div class="form-row-2">
              <input v-model="videoForm.title" type="text" placeholder="视频标题" />
              <select v-model="videoForm.source_type">
                <option value="bilibili">Bilibili (支持 BV 号或完整链接)</option>
                <option value="youtube">YouTube 视频链接</option>
                <option value="url">其他嵌入 URL</option>
              </select>
            </div>
            <div class="form-row-2">
              <input v-model="videoForm.video_url" type="text" placeholder="如 BV1TT4y1f7yt 或 https://www.youtube.com/watch?v=..." />
              <input v-model.number="videoForm.sort_order" type="number" placeholder="排序权重（越小越靠前）" />
            </div>
            <input v-model="videoForm.description" type="text" placeholder="简短介绍（可选）" />
            <div class="head-actions">
              <button v-if="editingVideoId" type="button" class="btn-ghost" @click="resetVideoForm">取消编辑</button>
              <button type="button" class="btn-primary" @click="saveVideo">
                {{ editingVideoId ? '更新视频' : '添加视频' }}
              </button>
            </div>
          </div>

          <div class="admin-card">
            <table class="admin-table">
              <thead>
                <tr>
                  <th>排序</th>
                  <th>标题 / 来源</th>
                  <th>视频地址</th>
                  <th style="width: 140px">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="v in videos" :key="v.id">
                  <td>{{ v.sort_order }}</td>
                  <td>
                    <div class="row-title">{{ v.title }}</div>
                    <div class="row-sub">{{ v.source_type }} · {{ v.description }}</div>
                  </td>
                  <td class="ellipsis">{{ v.video_url }}</td>
                  <td>
                    <div class="row-ops">
                      <button type="button" class="btn-sm" @click="editVideo(v)">编辑</button>
                      <button type="button" class="btn-sm danger" @click="deleteVideo(v.id)">删除</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
/* 脱离 xp.css 立体复古控件风格，提供清爽现代后台视觉 */
.admin-shell {
  min-height: 100vh;
  background: #f4f6fa;
  color: #1e293b;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-size: 14px;
}

.admin-shell button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  padding: 7px 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  transition: background 0.15s, border-color 0.15s;
}

.admin-shell input,
.admin-shell select,
.admin-shell textarea {
  box-sizing: border-box;
  font-family: inherit;
  font-size: 13.5px;
  padding: 8px 11px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  background: #ffffff;
  color: #0f172a;
  box-shadow: none;
  height: auto;
  outline: none;
}

.admin-shell input:focus,
.admin-shell select:focus,
.admin-shell textarea:focus {
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
}

.btn-primary {
  background: #2563eb !important;
  color: #ffffff !important;
}
.btn-primary:hover {
  background: #1d4ed8 !important;
}

.btn-ghost {
  background: #ffffff !important;
  border: 1px solid #cbd5e1 !important;
  color: #334155 !important;
}
.btn-ghost:hover {
  background: #f1f5f9 !important;
}

.btn-sm {
  padding: 4px 10px !important;
  font-size: 12px !important;
  background: #f1f5f9 !important;
  color: #1e293b !important;
}
.btn-sm.danger {
  background: #fee2e2 !important;
  color: #b91c1c !important;
}

.full {
  width: 100%;
}

/* 登录页 */
.admin-login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.admin-login-card {
  width: 380px;
  max-width: 100%;
  padding: 32px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.admin-login-card h1 {
  margin: 0;
  font-size: 20px;
}
.subtitle {
  margin: 0;
  color: #64748b;
  font-size: 13px;
}

.admin-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 13px;
  font-weight: 500;
}

/* 工作台布局 */
.admin-layout {
  display: flex;
  min-height: 100vh;
}

.admin-sidebar {
  width: 230px;
  flex-shrink: 0;
  background: #0f172a;
  color: #e2e8f0;
  padding: 18px 14px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.admin-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  padding: 0 6px;
}

.brand-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #38bdf8;
}

.admin-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.admin-nav button {
  justify-content: flex-start;
  color: #cbd5e1;
  padding: 10px 12px;
}

.admin-nav button:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}

.admin-nav button.active {
  background: #2563eb;
  color: #fff;
}

.admin-sidebar-footer {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.admin-user {
  font-size: 12px;
  color: #94a3b8;
  padding: 0 4px;
}

.admin-main {
  flex: 1;
  min-width: 0;
  padding: 24px 28px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.admin-alert {
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13px;
}
.admin-alert.ok { background: #dcfce7; color: #166534; }
.admin-alert.error { background: #fee2e2; color: #991b1b; }

.admin-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.section-head h2 {
  margin: 0;
  font-size: 20px;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.muted {
  font-size: 12px;
  color: #64748b;
}

.admin-card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  overflow-x: auto;
}

.form-card {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.form-row-3 {
  display: grid;
  grid-template-columns: 1fr 2fr 100px;
  gap: 10px;
}

.reply-row {
  display: flex;
  gap: 10px;
}
.reply-row input {
  flex: 1;
}

.post-meta-grid {
  display: grid;
  grid-template-columns: 2fr 1.2fr 1.2fr 120px;
  gap: 10px;
}

.summary-input {
  width: 100%;
}

.admin-split-editor {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  min-height: 460px;
}

.admin-split-editor textarea {
  height: 100%;
  resize: vertical;
  font-family: ui-monospace, Consolas, monospace;
  line-height: 1.6;
}

.admin-preview {
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 18px 22px;
  overflow-y: auto;
  max-height: 580px;
}

.admin-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.admin-table th,
.admin-table td {
  padding: 11px 14px;
  border-bottom: 1px solid #f1f5f9;
  text-align: left;
  vertical-align: middle;
}

.admin-table th {
  background: #f8fafc;
  color: #475569;
  font-weight: 600;
}

.row-title { font-weight: 600; color: #0f172a; }
.row-sub { font-size: 12px; color: #64748b; }
.row-ops { display: flex; gap: 6px; flex-wrap: wrap; }
.ellipsis { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.badge.published { background: #dcfce7; color: #166534; }
.badge.draft { background: #fef3c7; color: #92400e; }
.badge.trash { background: #fee2e2; color: #991b1b; }
.badge.admin { background: #f59e0b; color: #fff; margin-left: 4px; }

.admin-paint-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
}

.admin-paint-card {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow: hidden;
}

.admin-paint-card img {
  width: 100%;
  aspect-ratio: 540 / 340;
  object-fit: cover;
  display: block;
  border-bottom: 1px solid #e2e8f0;
}

.paint-card-body {
  padding: 10px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

@media (max-width: 820px) {
  .admin-layout { flex-direction: column; }
  .admin-sidebar { width: 100%; }
  .admin-split-editor,
  .post-meta-grid,
  .form-row-2,
  .form-row-3 { grid-template-columns: 1fr; }
}
</style>
