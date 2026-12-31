/**
 * MSN 实时消息与 SSE 在线人数全局 Store
 * 即使 MSN 窗口未打开或处于最小化状态，系统托盘仍可实时显示在线人数并弹出 XP 淡黄色气泡提醒。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api, type MsnMessage } from '@/utils/api';
import { playBalloonPop, playMsnAlert } from '@/utils/sound';

export interface TrayBalloon {
  id: number;
  title: string;
  text: string;
  /** 点击气泡后打开的应用 ID */
  targetAppId?: string;
}

export const useMsnStore = defineStore('msn', () => {
  const messages = ref<MsnMessage[]>([]);
  const onlineCount = ref(1);
  const connected = ref(false);
  const unreadCount = ref(0);
  const balloon = ref<TrayBalloon | null>(null);

  let eventSource: EventSource | null = null;
  let balloonTimer: number | null = null;
  /** 记录近期自己刚发出的消息 ID，避免给自己弹提示气泡 */
  const selfSentIds = new Set<number>();
  /** 回调钩子：查询 MSN 窗口当前是否处于激活聚焦状态 */
  let isMsnWindowFocusedFn: () => boolean = () => false;

  function registerFocusChecker(fn: () => boolean): void {
    isMsnWindowFocusedFn = fn;
  }

  function showBalloon(title: string, text: string, targetAppId?: string, withSound = true): void {
    balloon.value = { id: Date.now(), title, text, targetAppId };
    if (withSound) {
      playBalloonPop();
    }
    if (balloonTimer) window.clearTimeout(balloonTimer);
    balloonTimer = window.setTimeout(() => {
      balloon.value = null;
    }, 6500);
  }

  function dismissBalloon(): void {
    balloon.value = null;
    if (balloonTimer) {
      window.clearTimeout(balloonTimer);
      balloonTimer = null;
    }
  }

  function clearUnread(): void {
    unreadCount.value = 0;
  }

  /** 拉取历史留言 */
  async function fetchMessages(): Promise<void> {
    try {
      const res = await api.getMsnMessages();
      messages.value = res.items;
    } catch {
      // 网络波动时静默跳过，等待后续手动刷新或 SSE 推送
    }
  }

  /** 建立全局 SSE 长连接（幂等） */
  function connectStream(): void {
    if (eventSource || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }

    const es = new EventSource('/api/msn/stream');
    eventSource = es;

    es.onopen = () => {
      connected.value = true;
    };

    es.onerror = () => {
      connected.value = false;
    };

    es.addEventListener('init', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { onlineCount?: number };
        if (typeof data.onlineCount === 'number') {
          onlineCount.value = Math.max(1, data.onlineCount);
        }
      } catch {
        // 忽略格式异常帧
      }
    });

    es.addEventListener('online', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { count?: number };
        if (typeof data.count === 'number') {
          onlineCount.value = Math.max(1, data.count);
        }
      } catch {
        // 忽略格式异常帧
      }
    });

    es.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse((ev as MessageEvent).data) as MsnMessage;
        // 去重追加
        if (!messages.value.some((m) => m.id === msg.id)) {
          messages.value.push(msg);
          if (messages.value.length > 150) {
            messages.value.shift();
          }
        }

        const isSelf = selfSentIds.has(msg.id);
        if (isSelf) {
          selfSentIds.delete(msg.id);
          return;
        }

        // 若 MSN 窗口未聚焦或未打开，则增加未读数并弹出 XP 淡黄色气泡 + 提示音
        if (!isMsnWindowFocusedFn()) {
          unreadCount.value += 1;
          playMsnAlert();
          showBalloon(
            `MSN 新留言 · ${msg.nickname}`,
            msg.content.slice(0, 64) + (msg.content.length > 64 ? '…' : ''),
            'msn',
            false
          );
        }
      } catch {
        // 忽略格式异常帧
      }
    });

    es.addEventListener('delete', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { id?: number };
        if (typeof data.id === 'number') {
          messages.value = messages.value.filter((m) => m.id !== data.id);
        }
      } catch {
        // 忽略格式异常帧
      }
    });
  }

  /** 发送新留言 */
  async function sendMessage(nickname: string, avatarId: string, content: string): Promise<MsnMessage> {
    const res = await api.sendMsnMessage({ nickname, avatar_id: avatarId, content });
    selfSentIds.add(res.item.id);
    if (!messages.value.some((m) => m.id === res.item.id)) {
      messages.value.push(res.item);
    }
    return res.item;
  }

  /** 管理员删除留言 */
  async function deleteMessage(id: number): Promise<void> {
    await api.deleteMsnMessage(id);
    messages.value = messages.value.filter((m) => m.id !== id);
  }

  function disconnectStream(): void {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
      connected.value = false;
    }
  }

  return {
    messages,
    onlineCount,
    connected,
    unreadCount,
    balloon,
    registerFocusChecker,
    showBalloon,
    dismissBalloon,
    clearUnread,
    fetchMessages,
    connectStream,
    sendMessage,
    deleteMessage,
    disconnectStream
  };
});
