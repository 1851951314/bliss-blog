/**
 * 管理员登录状态 Store
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '@/utils/api';

export const useAuthStore = defineStore('auth', () => {
  const authenticated = ref(false);
  const username = ref<string | null>(null);
  const loaded = ref(false);
  const loginDialogVisible = ref(false);

  /** 向后端查询当前 HttpOnly Cookie 会话状态 */
  async function fetchMe(): Promise<void> {
    try {
      const res = await api.authMe();
      authenticated.value = res.authenticated;
      username.value = res.user?.username || null;
    } catch {
      authenticated.value = false;
      username.value = null;
    } finally {
      loaded.value = true;
    }
  }

  /** 执行登录并更新本地状态 */
  async function login(user: string, pass: string): Promise<void> {
    const res = await api.login(user, pass);
    authenticated.value = res.ok;
    username.value = res.user.username;
    loginDialogVisible.value = false;
  }

  /** 退出登录 */
  async function logout(): Promise<void> {
    await api.logout();
    authenticated.value = false;
    username.value = null;
  }

  function openLoginDialog(): void {
    loginDialogVisible.value = true;
  }

  function closeLoginDialog(): void {
    loginDialogVisible.value = false;
  }

  return {
    authenticated,
    username,
    loaded,
    loginDialogVisible,
    fetchMe,
    login,
    logout,
    openLoginDialog,
    closeLoginDialog
  };
});
