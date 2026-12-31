<!--
  XP 经典管理员登录对话框
-->
<script setup lang="ts">
import { ref } from 'vue';
import XpIcon from '@/components/XpIcon.vue';
import { useAuthStore } from '@/stores/authStore';
import { playError, playBalloonPop } from '@/utils/sound';

const authStore = useAuthStore();
const username = ref('admin');
const password = ref('');
const errorMsg = ref('');
const loading = ref(false);

async function submitLogin(): Promise<void> {
  if (!username.value.trim() || !password.value) {
    errorMsg.value = '请输入用户名和密码';
    return;
  }
  errorMsg.value = '';
  loading.value = true;
  try {
    await authStore.login(username.value.trim(), password.value);
    password.value = '';
    playBalloonPop();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '登录失败';
    playError();
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div v-if="authStore.loginDialogVisible" class="xp-login-backdrop" @click.self="authStore.closeLoginDialog()">
    <div class="xp-window-shell xp-login-dialog" role="dialog" aria-modal="true" aria-label="管理员登录">
      <div class="xp-titlebar" style="cursor: default">
        <div class="xp-titlebar-left">
          <XpIcon name="lock" :size="16" />
          <span class="xp-titlebar-text">登录到 XP Web OS</span>
        </div>
        <div class="xp-titlebar-controls">
          <button type="button" class="xp-ctrl-btn close" @click="authStore.closeLoginDialog()">×</button>
        </div>
      </div>

      <div class="xp-login-banner">
        <XpIcon name="xp-logo" :size="30" />
        <div>
          <div style="font-size: 16px; font-weight: 700">站长身份验证</div>
          <div style="font-size: 11px; opacity: 0.9">登录后可解锁桌面新建/编辑文章与 /admin 后台</div>
        </div>
      </div>

      <form class="xp-login-form" @submit.prevent="submitLogin">
        <div class="field-row-stacked">
          <label for="xp-login-user">用户名(U):</label>
          <input id="xp-login-user" v-model="username" type="text" autocomplete="username" />
        </div>
        <div class="field-row-stacked">
          <label for="xp-login-pass">密码(P):</label>
          <input
            id="xp-login-pass"
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="请输入管理员密码"
          />
        </div>
        <div v-if="errorMsg" class="xp-login-error">{{ errorMsg }}</div>
        <div class="xp-login-actions">
          <button type="submit" :disabled="loading">{{ loading ? '验证中...' : '确定' }}</button>
          <button type="button" @click="authStore.closeLoginDialog()">取消</button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.xp-login-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9900;
  background: rgba(15, 35, 70, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.xp-login-dialog {
  position: relative;
  width: 360px;
  max-width: 100%;
  min-height: 0;
}

.xp-login-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: linear-gradient(135deg, #0b5bd3 0%, #3a95ff 100%);
  color: #fff;
}

.xp-login-form {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.xp-login-error {
  padding: 6px 8px;
  background: #fde8e8;
  border: 1px solid #d93838;
  color: #a11a1a;
  font-size: 12px;
  border-radius: 2px;
}

.xp-login-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}
</style>
