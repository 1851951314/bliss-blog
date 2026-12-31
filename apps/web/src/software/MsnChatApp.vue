<!--
  MSN 实时留言板（MsnChatApp.vue）
  对接后端原生 SSE 实时推送：支持访客设置昵称、选择 8 款内置复古头像、
  管理员自动带金色「站长」徽章，管理员可直接删除不当留言。
-->
<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { useAuthStore } from '@/stores/authStore';
import { useMsnStore } from '@/stores/msnStore';

const msnStore = useMsnStore();
const authStore = useAuthStore();

const AVATAR_LIST = [
  { id: 'msn-blue', label: '蓝小人' },
  { id: 'msn-green', label: '绿小人' },
  { id: 'msn-cat', label: '橘猫' },
  { id: 'msn-dog', label: '小狗' },
  { id: 'msn-duck', label: '小黄鸭' },
  { id: 'msn-star', label: '星星' },
  { id: 'msn-coffee', label: '咖啡' },
  { id: 'msn-alien', label: '外星人' }
];

const nickname = ref(localStorage.getItem('xp-msn-nick') || '');
const selectedAvatar = ref(localStorage.getItem('xp-msn-avatar') || 'msn-blue');
const content = ref('');
const sending = ref(false);
const errorMsg = ref('');
const showAvatarPicker = ref(false);
const listRef = ref<HTMLElement | null>(null);

function scrollToBottom(): void {
  nextTick(() => {
    if (listRef.value) {
      listRef.value.scrollTop = listRef.value.scrollHeight;
    }
  });
}

function chooseAvatar(id: string): void {
  selectedAvatar.value = id;
  localStorage.setItem('xp-msn-avatar', id);
  showAvatarPicker.value = false;
}

function formatMsgTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(5, 16);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

async function handleSend(): Promise<void> {
  const text = content.value.trim();
  if (!text) return;

  const nick = nickname.value.trim() || (authStore.authenticated ? authStore.username || '站长' : '匿名访客');
  localStorage.setItem('xp-msn-nick', nick);

  sending.value = true;
  errorMsg.value = '';
  try {
    await msnStore.sendMessage(nick, selectedAvatar.value, text);
    content.value = '';
    scrollToBottom();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '发送失败';
  } finally {
    sending.value = false;
  }
}

async function handleDelete(id: number): Promise<void> {
  if (!window.confirm('确定删除这条留言吗？')) return;
  try {
    await msnStore.deleteMessage(id);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '删除失败';
  }
}

watch(
  () => msnStore.messages.length,
  () => scrollToBottom()
);

onMounted(() => {
  msnStore.clearUnread();
  if (authStore.authenticated && !nickname.value) {
    nickname.value = authStore.username || '站长';
  }
  void msnStore.fetchMessages().then(scrollToBottom);
  msnStore.connectStream();
});
</script>

<template>
  <div class="msn-root">
    <!-- MSN 复古青蓝渐变顶部状态栏 -->
    <header class="msn-header">
      <div class="msn-header-left">
        <XpIcon :name="selectedAvatar" :size="36" />
        <div>
          <div class="msn-title">MSN Messenger 留言墙</div>
          <div class="msn-sub">
            <span class="msn-dot" :class="{ online: msnStore.connected }" />
            {{ msnStore.connected ? '实时连接 (SSE)' : '重连中...' }} · 当前在线
            <strong>{{ msnStore.onlineCount }}</strong> 人
          </div>
        </div>
      </div>
      <button type="button" class="msn-refresh-btn" @click="msnStore.fetchMessages()">刷新</button>
    </header>

    <!-- 消息记录列表 -->
    <section ref="listRef" class="msn-messages">
      <div v-if="msnStore.messages.length === 0" class="msn-empty">
        还没有留言，快来抢占沙发吧～
      </div>

      <article
        v-for="msg in msnStore.messages"
        :key="msg.id"
        class="msn-msg-row"
        :class="{ 'is-admin': msg.is_admin === 1 }"
      >
        <XpIcon :name="msg.avatar_id || 'msn-blue'" :size="30" />
        <div class="msn-msg-main">
          <div class="msn-msg-meta">
            <strong class="msn-nick">{{ msg.nickname }}</strong>
            <span v-if="msg.is_admin === 1" class="admin-badge">站长</span>
            <span class="msn-time">{{ formatMsgTime(msg.created_at) }}</span>
            <button
              v-if="authStore.authenticated"
              type="button"
              class="msn-del-btn"
              title="删除该留言"
              @click="handleDelete(msg.id)"
            >
              删除
            </button>
          </div>
          <div class="msn-msg-text">{{ msg.content }}</div>
        </div>
      </article>
    </section>

    <!-- 底部输入区 -->
    <footer class="msn-composer">
      <div class="msn-composer-bar">
        <div class="avatar-picker-wrap">
          <button
            type="button"
            class="avatar-trigger"
            title="选择复古头像"
            @click="showAvatarPicker = !showAvatarPicker"
          >
            <XpIcon :name="selectedAvatar" :size="20" />
            <span>换头像</span>
          </button>
          <div v-if="showAvatarPicker" class="avatar-popover">
            <button
              v-for="av in AVATAR_LIST"
              :key="av.id"
              type="button"
              class="avatar-option"
              :class="{ active: selectedAvatar === av.id }"
              :title="av.label"
              @click="chooseAvatar(av.id)"
            >
              <XpIcon :name="av.id" :size="26" />
            </button>
          </div>
        </div>

        <input
          v-model="nickname"
          type="text"
          maxlength="24"
          placeholder="你的昵称"
          class="msn-nick-input"
        />
        <span v-if="authStore.authenticated" class="admin-hint">将以站长身份发言</span>
      </div>

      <div class="msn-input-row">
        <textarea
          v-model="content"
          rows="2"
          maxlength="500"
          placeholder="写点什么吧（Enter 发送，Shift+Enter 换行）..."
          class="msn-textarea"
          @keydown.enter.exact.prevent="handleSend"
        />
        <button type="button" class="msn-send-btn" :disabled="sending" @click="handleSend">
          {{ sending ? '发送中' : '发送' }}
        </button>
      </div>
      <div v-if="errorMsg" class="msn-error">{{ errorMsg }}</div>
    </footer>
  </div>
</template>

<style scoped>
.msn-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #e9f2fc;
}

.msn-header {
  padding: 8px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: linear-gradient(180deg, #b8daf7 0%, #dceeff 65%, #ffffff 100%);
  border-bottom: 1px solid #91b9de;
}

.msn-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.msn-title {
  font-size: 13px;
  font-weight: 700;
  color: #163b69;
}

.msn-sub {
  font-size: 11px;
  color: #365a82;
  display: flex;
  align-items: center;
  gap: 4px;
}

.msn-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #d97706;
}
.msn-dot.online {
  background: #16a34a;
}

.msn-refresh-btn {
  min-width: 0;
  padding: 3px 10px;
}

.msn-messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px;
  background: #ffffff;
  border-bottom: 1px solid #a9c5e2;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.msn-empty {
  padding: 32px;
  text-align: center;
  color: #777;
}

.msn-msg-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 6px;
  background: #f5f9ff;
  border: 1px solid #e1ecf8;
}

.msn-msg-row.is-admin {
  background: #fffbeb;
  border-color: #fde68a;
}

.msn-msg-main {
  flex: 1;
  min-width: 0;
}

.msn-msg-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 3px;
  flex-wrap: wrap;
}

.msn-nick {
  font-size: 12px;
  color: #163b69;
}

.admin-badge {
  padding: 0 5px;
  border-radius: 3px;
  background: #f59e0b;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
}

.msn-time {
  font-size: 11px;
  color: #6b7280;
}

.msn-del-btn {
  margin-left: auto;
  padding: 0 6px;
  min-width: 0;
  font-size: 11px;
  color: #b91c1c;
}

.msn-msg-text {
  font-size: 13px;
  line-height: 1.5;
  color: #1f2937;
  white-space: pre-wrap;
  word-break: break-word;
}

.msn-composer {
  padding: 8px 10px;
  background: #e3effb;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.msn-composer-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.avatar-picker-wrap {
  position: relative;
}

.avatar-trigger {
  min-width: 0;
  padding: 2px 7px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.avatar-popover {
  position: absolute;
  left: 0;
  bottom: calc(100% + 4px);
  padding: 6px;
  background: #fff;
  border: 1px solid #7f9db9;
  box-shadow: 2px 3px 10px rgba(0, 0, 0, 0.25);
  border-radius: 4px;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  z-index: 20;
}

.avatar-option {
  padding: 3px;
  min-width: 0;
  border: 1px solid transparent;
  background: transparent;
  box-shadow: none;
  cursor: pointer;
}

.avatar-option:hover,
.avatar-option.active {
  background: #dcebff;
  border-color: #316ac5;
}

.msn-nick-input {
  width: 130px;
}

.admin-hint {
  font-size: 11px;
  color: #b45309;
  font-weight: 600;
}

.msn-input-row {
  display: flex;
  gap: 6px;
}

.msn-textarea {
  flex: 1;
  resize: none;
  padding: 6px 8px;
  font-family: inherit;
  font-size: 12.5px;
}

.msn-send-btn {
  width: 68px;
  font-weight: 700;
}

.msn-error {
  font-size: 11px;
  color: #b91c1c;
}
</style>
