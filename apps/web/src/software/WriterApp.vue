<!--
  写字板（WriterApp.vue）— 现代舒适阅读器与管理员桌面编辑器
  特性：
   - XP 复古外框 + 现代清爽排版正文区（舒适字体、行距、留白、代码高亮与一键复制、目录 TOC、阅读量）
   - 管理员登录态下可原地切换至 Markdown 编辑模式
   - 支持直接拖拽图片或粘贴剪贴板图片上传至 /api/uploads/image 并自动插入 Markdown
-->
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { useWindowStore } from '@/os/windowStore';
import { useAuthStore } from '@/stores/authStore';
import { api, type PostComment, type PostItem, type PostStatus } from '@/utils/api';
import { renderMarkdownWithToc } from '@/utils/markdown';
import { playBalloonPop } from '@/utils/sound';

const props = defineProps<{
  windowId: string;
  slug?: string;
  isNew?: boolean;
  initialEdit?: boolean;
}>();

const windowStore = useWindowStore();
const authStore = useAuthStore();

const loading = ref(false);
const saving = ref(false);
const uploading = ref(false);
const errorMsg = ref('');
const statusTip = ref('');
const isEditing = ref(Boolean(props.initialEdit || props.isNew));
const currentSlug = ref(props.slug || '');
const post = ref<PostItem | null>(null);

// 编辑表单字段
const formTitle = ref('');
const formSlug = ref('');
const formTags = ref('');
const formSummary = ref('');
const formStatus = ref<PostStatus>('published');
const formContent = ref('# 新文章标题\n\n在这里开始书写你的内容……\n');

const editorRef = ref<HTMLTextAreaElement | null>(null);
const readerRef = ref<HTMLElement | null>(null);

// === 文章点赞与 BBS 复古评论区状态 ===
const comments = ref<PostComment[]>([]);
const likedPostIds = ref<Set<number>>(new Set(JSON.parse(localStorage.getItem('xp-liked-posts') || '[]')));
const liking = ref(false);
const commentNick = ref(localStorage.getItem('xp-comment-nick') || '');
const commentAvatar = ref(localStorage.getItem('xp-msn-avatar') || 'msn-blue');
const commentContent = ref('');
const commentSending = ref(false);
const commentErr = ref('');
const COMMENT_AVATARS = ['msn-blue', 'msn-green', 'msn-cat', 'msn-dog', 'msn-duck', 'msn-star', 'msn-coffee', 'msn-alien'];

const hasLikedCurrent = computed(() => Boolean(post.value && likedPostIds.value.has(post.value.id)));

async function fetchComments(postId: number): Promise<void> {
  try {
    const res = await api.getPostComments(postId);
    comments.value = res.items;
  } catch {
    comments.value = [];
  }
}

async function handleLike(): Promise<void> {
  if (!post.value || liking.value) return;
  liking.value = true;
  try {
    const res = await api.likePost(post.value.id);
    post.value.likes = res.likes;
    likedPostIds.value.add(post.value.id);
    localStorage.setItem('xp-liked-posts', JSON.stringify(Array.from(likedPostIds.value)));
    playBalloonPop();
  } catch {
    // 忽略限流或网络异常
  } finally {
    liking.value = false;
  }
}

async function submitComment(): Promise<void> {
  if (!post.value) return;
  const text = commentContent.value.trim();
  if (!text) return;
  const nick = commentNick.value.trim() || (authStore.authenticated ? authStore.username || '站长' : '匿名读者');
  localStorage.setItem('xp-comment-nick', nick);
  localStorage.setItem('xp-msn-avatar', commentAvatar.value);

  commentSending.value = true;
  commentErr.value = '';
  try {
    const res = await api.addPostComment(post.value.id, {
      nickname: nick,
      avatar_id: commentAvatar.value,
      content: text
    });
    comments.value.push(res.item);
    commentContent.value = '';
    playBalloonPop();
  } catch (err) {
    commentErr.value = err instanceof Error ? err.message : '评论提交失败';
  } finally {
    commentSending.value = false;
  }
}

async function deleteComment(id: number): Promise<void> {
  if (!window.confirm('确定删除这条评论吗？')) return;
  try {
    await api.deleteComment(id);
    comments.value = comments.value.filter((c) => c.id !== id);
  } catch {
    // 忽略
  }
}

const rendered = computed(() => {
  const mdSource = isEditing.value ? formContent.value : post.value?.content_md || '';
  return renderMarkdownWithToc(mdSource);
});

function syncFormFromPost(p: PostItem): void {
  formTitle.value = p.title;
  formSlug.value = p.slug;
  formTags.value = p.tags.join(', ');
  formSummary.value = p.summary;
  formStatus.value = p.status;
  formContent.value = p.content_md || '';
}

async function loadPost(slug: string): Promise<void> {
  if (!slug) return;
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await api.getPostBySlug(slug);
    post.value = res.item;
    currentSlug.value = res.item.slug;
    syncFormFromPost(res.item);
    windowStore.updateWindowTitle(props.windowId, `写字板 - ${res.item.title}`);
    void fetchComments(res.item.id);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载文章失败';
  } finally {
    loading.value = false;
  }
}

function enterEdit(): void {
  if (!authStore.authenticated) {
    authStore.openLoginDialog();
    return;
  }
  if (post.value) syncFormFromPost(post.value);
  isEditing.value = true;
}

async function savePost(overrideStatus?: PostStatus): Promise<void> {
  if (!formTitle.value.trim()) {
    errorMsg.value = '文章标题不能为空';
    return;
  }
  saving.value = true;
  errorMsg.value = '';
  statusTip.value = '';
  const targetStatus = overrideStatus || formStatus.value;

  try {
    if (post.value) {
      const res = await api.updatePost(post.value.id, {
        title: formTitle.value.trim(),
        slug: formSlug.value.trim() || undefined,
        summary: formSummary.value.trim(),
        tags: formTags.value,
        status: targetStatus,
        content_md: formContent.value
      });
      post.value = res.item;
    } else {
      const res = await api.createPost({
        title: formTitle.value.trim(),
        slug: formSlug.value.trim() || undefined,
        summary: formSummary.value.trim(),
        tags: formTags.value,
        status: targetStatus,
        content_md: formContent.value
      });
      post.value = res.item;
    }

    currentSlug.value = post.value.slug;
    formStatus.value = post.value.status;
    windowStore.updateWindowTitle(props.windowId, `写字板 - ${post.value.title}`);
    windowStore.updateWindowProps(props.windowId, { slug: post.value.slug, isNew: false });
    windowStore.triggerDesktopRefresh();
    isEditing.value = false;
    statusTip.value = '已保存！';
    window.setTimeout(() => {
      statusTip.value = '';
    }, 2500);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '保存失败';
  } finally {
    saving.value = false;
  }
}

/** 在光标处插入 Markdown 图片语法 */
function insertAtCursor(snippet: string): void {
  const el = editorRef.value;
  if (!el) {
    formContent.value += `\n${snippet}\n`;
    return;
  }
  const start = el.selectionStart;
  const end = el.selectionEnd;
  formContent.value =
    formContent.value.slice(0, start) + snippet + formContent.value.slice(end);
}

async function handleImageUpload(file: File): Promise<void> {
  if (!file.type.startsWith('image/')) return;
  uploading.value = true;
  errorMsg.value = '';
  try {
    const res = await api.uploadBlogImage(file);
    insertAtCursor(`\n![${file.name}](${res.url})\n`);
    statusTip.value = '图片已上传并插入';
    window.setTimeout(() => {
      statusTip.value = '';
    }, 2500);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '图片上传失败';
  } finally {
    uploading.value = false;
  }
}

function onEditorDrop(e: DragEvent): void {
  const files = e.dataTransfer?.files;
  if (!files || files.length === 0) return;
  const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
  if (!imageFile) return;
  e.preventDefault();
  void handleImageUpload(imageFile);
}

function onEditorPaste(e: ClipboardEvent): void {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of Array.from(items)) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) {
        e.preventDefault();
        void handleImageUpload(file);
        return;
      }
    }
  }
}

/** 点击代码块上的“复制”按钮 */
function onReaderClick(e: MouseEvent): void {
  const btn = (e.target as HTMLElement).closest('.md-copy-btn') as HTMLButtonElement | null;
  if (!btn) return;
  const raw = decodeURIComponent(btn.dataset.code || '');
  navigator.clipboard?.writeText(raw).then(() => {
    const prev = btn.textContent;
    btn.textContent = '已复制';
    window.setTimeout(() => {
      btn.textContent = prev || '复制';
    }, 1500);
  }).catch(() => {});
}

function scrollToHeading(id: string): void {
  const el = readerRef.value?.querySelector(`#${CSS.escape(id)}`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function copyShareLink(): Promise<void> {
  if (!currentSlug.value) return;
  const url = `${window.location.origin}/post/${encodeURIComponent(currentSlug.value)}`;
  try {
    await navigator.clipboard.writeText(url);
    statusTip.value = '已复制文章链接';
    window.setTimeout(() => {
      statusTip.value = '';
    }, 2000);
  } catch {
    statusTip.value = url;
  }
}

watch(
  () => props.slug,
  (nextSlug) => {
    if (nextSlug && nextSlug !== currentSlug.value) {
      isEditing.value = false;
      void loadPost(nextSlug);
    }
  }
);

onMounted(() => {
  if (props.slug) {
    void loadPost(props.slug);
  } else if (props.isNew) {
    isEditing.value = true;
  }
});
</script>

<template>
  <div class="writer-root">
    <!-- XP 风格菜单/工具栏 -->
    <div class="writer-toolbar">
      <div class="writer-toolbar-left">
        <template v-if="!isEditing">
          <button v-if="authStore.authenticated" type="button" @click="enterEdit">
            编辑文章
          </button>
          <button v-if="currentSlug" type="button" @click="copyShareLink">复制分享链接</button>
          <button v-if="currentSlug" type="button" @click="loadPost(currentSlug)">刷新</button>
        </template>
        <template v-else>
          <button type="button" :disabled="saving" @click="savePost('published')">
            {{ saving ? '保存中...' : '保存并发布' }}
          </button>
          <button type="button" :disabled="saving" @click="savePost('draft')">存为草稿</button>
          <button v-if="post" type="button" @click="isEditing = false">返回阅读</button>
          <span class="upload-tip">
            {{ uploading ? '正在上传图片...' : '支持拖拽 / 粘贴图片直传' }}
          </span>
        </template>
      </div>
      <div class="writer-toolbar-right">
        <span v-if="statusTip" class="status-tip">{{ statusTip }}</span>
        <span v-if="errorMsg" class="error-tip">{{ errorMsg }}</span>
      </div>
    </div>

    <!-- 阅读态：现代清晰排版 + 右侧 TOC -->
    <div v-if="!isEditing" class="writer-read-shell">
      <div v-if="loading" class="writer-loading">正在打开文档...</div>
      <div v-else-if="post" class="writer-read-layout">
        <article ref="readerRef" class="writer-article" @click="onReaderClick">
          <header class="writer-meta-header">
            <div class="writer-badges">
              <span v-if="post.status === 'trash'" class="status-badge trash">回收站废稿</span>
              <span v-else-if="post.status === 'draft'" class="status-badge draft">草稿</span>
              <span v-for="t in post.tags" :key="t" class="writer-tag">#{{ t }}</span>
            </div>
            <div class="writer-meta-info">
              <span>发布于 {{ post.created_at.slice(0, 10) }}</span>
              <span>·</span>
              <span>{{ post.views }} 次阅读</span>
            </div>
          </header>

          <div class="writer-markdown-body" v-html="rendered.html" />

          <!-- 文末点赞与复古 BBS 评论区 -->
          <section class="bbs-interact">
            <div class="bbs-like-row">
              <button
                type="button"
                class="bbs-like-btn"
                :class="{ liked: hasLikedCurrent }"
                :disabled="liking"
                @click="handleLike"
              >
                <span>{{ hasLikedCurrent ? '❤️ 已推荐' : '👍 点赞推荐' }}</span>
                <strong class="like-count">{{ post.likes ?? 0 }}</strong>
              </button>
              <span class="bbs-like-tip">觉得文章有意思？点个赞或留下你的足迹～</span>
            </div>

            <div class="bbs-comments-box">
              <div class="bbs-comments-head">
                <strong>BBS 读者评论 ({{ comments.length }})</strong>
              </div>

              <div v-if="comments.length === 0" class="bbs-empty">
                暂时还没有评论，快来抢占一楼沙发！
              </div>

              <div v-for="(c, idx) in comments" :key="c.id" class="bbs-comment-row">
                <XpIcon :name="c.avatar_id || 'msn-blue'" :size="28" />
                <div class="bbs-comment-main">
                  <div class="bbs-comment-meta">
                    <span class="bbs-floor">#{{ idx + 1 }}</span>
                    <strong>{{ c.nickname }}</strong>
                    <span v-if="c.is_admin === 1" class="bbs-admin-badge">站长</span>
                    <span class="bbs-time">{{ c.created_at.slice(0, 16).replace('T', ' ') }}</span>
                    <button
                      v-if="authStore.authenticated"
                      type="button"
                      class="bbs-del-btn"
                      @click="deleteComment(c.id)"
                    >
                      删除
                    </button>
                  </div>
                  <div class="bbs-comment-text">{{ c.content }}</div>
                </div>
              </div>

              <form class="bbs-form" @submit.prevent="submitComment">
                <div class="bbs-form-top">
                  <input v-model="commentNick" type="text" maxlength="24" placeholder="你的昵称" />
                  <select v-model="commentAvatar">
                    <option v-for="av in COMMENT_AVATARS" :key="av" :value="av">
                      头像: {{ av.replace('msn-', '') }}
                    </option>
                  </select>
                </div>
                <textarea
                  v-model="commentContent"
                  rows="2"
                  maxlength="500"
                  placeholder="写下你的评论或复古回忆..."
                />
                <div class="bbs-form-foot">
                  <span v-if="commentErr" class="error-tip">{{ commentErr }}</span>
                  <button type="submit" :disabled="commentSending">
                    {{ commentSending ? '提交中...' : '发表评论' }}
                  </button>
                </div>
              </form>
            </div>
          </section>
        </article>

        <!-- 目录 TOC -->
        <aside v-if="rendered.toc.length > 0" class="writer-toc">
          <div class="writer-toc-title">本文目录</div>
          <button
            v-for="item in rendered.toc"
            :key="item.id"
            type="button"
            class="writer-toc-link"
            :class="`lv-${item.level}`"
            @click="scrollToHeading(item.id)"
          >
            {{ item.text }}
          </button>
        </aside>
      </div>
      <div v-else class="writer-loading">请选择一篇文章阅读，或在菜单中新建文章。</div>
    </div>

    <!-- 管理员原地 Markdown 编辑态 -->
    <div v-else class="writer-editor-shell">
      <div class="writer-form-grid">
        <input v-model="formTitle" type="text" placeholder="文章标题" class="editor-title-input" />
        <input v-model="formSlug" type="text" placeholder="自定义 Slug（留空自动生成）" />
        <input v-model="formTags" type="text" placeholder="标签，逗号分隔" />
        <select v-model="formStatus">
          <option value="published">已发布</option>
          <option value="draft">草稿</option>
          <option value="trash">回收站</option>
        </select>
      </div>
      <input v-model="formSummary" type="text" placeholder="文章摘要（可选，留空自动提取正文）" class="editor-summary-input" />

      <div class="writer-split">
        <textarea
          ref="editorRef"
          v-model="formContent"
          class="writer-textarea"
          placeholder="在此输入 Markdown 内容，可直接拖入或粘贴图片上传..."
          @drop="onEditorDrop"
          @dragover.prevent
          @paste="onEditorPaste"
        />
        <div class="writer-preview">
          <div class="writer-markdown-body" v-html="rendered.html" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.writer-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #ece9d8;
}

.writer-toolbar {
  padding: 5px 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid #c5c2b8;
  background: #ece9d8;
}

.writer-toolbar-left,
.writer-toolbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.upload-tip {
  font-size: 11px;
  color: #555;
}

.status-tip {
  font-size: 12px;
  color: #15803d;
  font-weight: 600;
}

.error-tip {
  font-size: 12px;
  color: #b91c1c;
  font-weight: 600;
}

.writer-read-shell {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: #f8fafc;
}

.writer-loading {
  padding: 40px;
  text-align: center;
  color: #64748b;
  font-size: 14px;
}

.writer-read-layout {
  display: flex;
  height: 100%;
  min-height: 0;
}

.writer-article {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  padding: 28px 36px 48px;
  background: #ffffff;
}

.writer-meta-header {
  margin-bottom: 18px;
  padding-bottom: 12px;
  border-bottom: 1px dashed #cbd5e1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.writer-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.writer-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 12px;
}

.status-badge {
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
}
.status-badge.trash { background: #fee2e2; color: #991b1b; }
.status-badge.draft { background: #fef3c7; color: #92400e; }

.writer-meta-info {
  display: flex;
  gap: 6px;
  font-size: 12px;
  color: #64748b;
}

.writer-toc {
  width: 200px;
  flex-shrink: 0;
  padding: 20px 14px;
  overflow-y: auto;
  border-left: 1px solid #e2e8f0;
  background: #f8fafc;
}

.writer-toc-title {
  font-size: 12px;
  font-weight: 700;
  color: #475569;
  margin-bottom: 10px;
}

.writer-toc-link {
  display: block;
  width: 100%;
  padding: 4px 6px;
  min-width: 0;
  border: none;
  background: transparent;
  box-shadow: none;
  text-align: left;
  font-size: 12px;
  color: #334155;
  cursor: pointer;
  border-radius: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.writer-toc-link:hover {
  background: #e2e8f0;
  color: #0f172a;
}

.writer-toc-link.lv-2 { padding-left: 14px; }
.writer-toc-link.lv-3 { padding-left: 24px; font-size: 11px; color: #64748b; }

.writer-editor-shell {
  flex: 1;
  min-height: 0;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #f1f5f9;
}

.writer-form-grid {
  display: grid;
  grid-template-columns: 2fr 1.2fr 1.2fr 110px;
  gap: 6px;
}

.editor-title-input {
  font-weight: 700;
}

.editor-summary-input {
  width: 100%;
}

.writer-split {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.writer-textarea {
  width: 100%;
  height: 100%;
  resize: none;
  padding: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 1.6;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  background: #fff;
}

.writer-preview {
  overflow-y: auto;
  padding: 16px 20px;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  background: #fff;
}

@media (max-width: 767px) {
  .writer-toc { display: none; }
  .writer-article { padding: 18px 16px 36px; }
  .writer-form-grid { grid-template-columns: 1fr; }
  .writer-split { grid-template-columns: 1fr; }
  .writer-preview { display: none; }
}

/* ============ 文末 BBS 点赞与评论区 ============ */
.bbs-interact {
  margin-top: 36px;
  padding-top: 20px;
  border-top: 2px solid #e2e8f0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.bbs-like-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.bbs-like-btn {
  padding: 7px 16px;
  border: 1px solid #93c5fd;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  box-shadow: none;
}

.bbs-like-btn:hover {
  background: #dbeafe;
}

.bbs-like-btn.liked {
  border-color: #fda4af;
  background: #fff1f2;
  color: #be123c;
}

.like-count {
  font-variant-numeric: tabular-nums;
}

.bbs-like-tip {
  font-size: 12px;
  color: #64748b;
}

.bbs-comments-box {
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  overflow: hidden;
  background: #f8fafc;
}

.bbs-comments-head {
  padding: 8px 14px;
  background: linear-gradient(90deg, #e0ecff 0%, #f1f5f9 100%);
  border-bottom: 1px solid #cbd5e1;
  font-size: 13px;
  color: #1e3a8a;
}

.bbs-empty {
  padding: 18px;
  text-align: center;
  font-size: 12px;
  color: #64748b;
}

.bbs-comment-row {
  display: flex;
  gap: 10px;
  padding: 11px 14px;
  border-bottom: 1px solid #e2e8f0;
  background: #ffffff;
}

.bbs-comment-main {
  flex: 1;
  min-width: 0;
}

.bbs-comment-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
  font-size: 12px;
}

.bbs-floor {
  padding: 0 5px;
  border-radius: 3px;
  background: #e2e8f0;
  color: #334155;
  font-size: 11px;
  font-family: ui-monospace, monospace;
}

.bbs-admin-badge {
  padding: 0 5px;
  border-radius: 3px;
  background: #f59e0b;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
}

.bbs-time {
  color: #64748b;
  font-size: 11px;
}

.bbs-del-btn {
  margin-left: auto;
  min-width: 0;
  padding: 1px 6px;
  font-size: 11px;
  color: #b91c1c;
}

.bbs-comment-text {
  font-size: 13.5px;
  line-height: 1.55;
  color: #1f2937;
  white-space: pre-wrap;
  word-break: break-word;
}

.bbs-form {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bbs-form-top {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.bbs-form textarea {
  width: 100%;
  resize: vertical;
  padding: 8px;
  font-family: inherit;
  font-size: 13px;
}

.bbs-form-foot {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 10px;
}
</style>
