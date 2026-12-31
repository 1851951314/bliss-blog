/**
 * 千千静听全局播放器 Pinia Store
 * 关键特性：
 *  - 独立持有单个 <audio> 实例，最小化或关闭千千静听窗口时音乐持续不中断
 *  - 集成 Web Audio API AnalyserNode，为面板提供实时频谱数据
 *  - 支持拖放本地 MP3/OGG/WAV 文件（使用 URL.createObjectURL，零服务器流量）
 *  - 控制桌面悬浮滚动歌词条的全局开关
 */
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api, type TrackItem } from '@/utils/api';
import { findCurrentLyricIndex, parseLrc, type LyricLine } from './lrcParser';

export const usePlayerStore = defineStore('player', () => {
  const playlist = ref<TrackItem[]>([]);
  const currentIndex = ref(-1);
  const isPlaying = ref(false);
  const currentTime = ref(0);
  const duration = ref(0);
  const volume = ref(0.75);
  const loopMode = ref<'all' | 'one'>('all');
  const showDesktopLyrics = ref(true);
  const errorMsg = ref('');
  const loaded = ref(false);

  /** 全局单例 Audio 元素 */
  let audioEl: HTMLAudioElement | null = null;
  let audioCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let mediaSourceConnected = false;
  /** 本地拖拽创建的 ObjectURL 集合，供后续释放 */
  const localObjectUrls: string[] = [];

  const currentTrack = computed<TrackItem | null>(() => {
    if (currentIndex.value < 0 || currentIndex.value >= playlist.value.length) return null;
    return playlist.value[currentIndex.value];
  });

  const lyrics = computed<LyricLine[]>(() => parseLrc(currentTrack.value?.lrc_content || ''));

  const currentLyricIndex = computed(() => findCurrentLyricIndex(lyrics.value, currentTime.value));

  const currentLyricText = computed(() => {
    const idx = currentLyricIndex.value;
    if (idx >= 0 && lyrics.value[idx]) return lyrics.value[idx].text;
    if (currentTrack.value) return `${currentTrack.value.artist} - ${currentTrack.value.title}`;
    return '';
  });

  const nextLyricText = computed(() => {
    const idx = currentLyricIndex.value;
    if (idx >= 0 && lyrics.value[idx + 1]) return lyrics.value[idx + 1].text;
    return '';
  });

  /** 初始化底层 Audio 实例与事件监听 */
  function ensureAudio(): HTMLAudioElement {
    if (audioEl) return audioEl;
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.preload = 'metadata';
    el.volume = volume.value;

    el.addEventListener('timeupdate', () => {
      currentTime.value = el.currentTime || 0;
    });
    el.addEventListener('loadedmetadata', () => {
      duration.value = Number.isFinite(el.duration) ? el.duration : 0;
    });
    el.addEventListener('play', () => {
      isPlaying.value = true;
      errorMsg.value = '';
    });
    el.addEventListener('pause', () => {
      isPlaying.value = false;
    });
    el.addEventListener('ended', () => {
      if (loopMode.value === 'one') {
        el.currentTime = 0;
        void el.play().catch(() => {});
      } else {
        nextTrack();
      }
    });
    el.addEventListener('error', () => {
      isPlaying.value = false;
      errorMsg.value = '音频加载失败，请检查地址或跨域配置';
    });

    audioEl = el;
    return el;
  }

  /** 初始化 Web Audio AnalyserNode（需在用户交互后触发） */
  function ensureAnalyser(): AnalyserNode | null {
    const el = ensureAudio();
    if (analyser) {
      if (audioCtx?.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return analyser;
    }

    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      if (!mediaSourceConnected) {
        const source = audioCtx.createMediaElementSource(el);
        source.connect(analyser);
        analyser.connect(audioCtx.destination);
        mediaSourceConnected = true;
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return analyser;
    } catch {
      return null;
    }
  }

  /** 从后端加载播放列表（保留已拖入的本地临时音频） */
  async function loadPlaylist(force = false): Promise<void> {
    if (loaded.value && !force) return;
    try {
      const res = await api.getTracks();
      const localOnes = playlist.value.filter((t) => t.isLocal);
      playlist.value = [...res.items, ...localOnes];
      loaded.value = true;
      if (currentIndex.value === -1 && playlist.value.length > 0) {
        currentIndex.value = 0;
        const el = ensureAudio();
        el.src = playlist.value[0].audio_url;
      }
    } catch {
      errorMsg.value = '歌单读取失败';
    }
  }

  /** 播放指定索引曲目 */
  async function playTrackAt(index: number): Promise<void> {
    if (index < 0 || index >= playlist.value.length) return;
    const track = playlist.value[index];
    const el = ensureAudio();
    currentIndex.value = index;
    errorMsg.value = '';
    if (el.src !== new URL(track.audio_url, window.location.href).href) {
      el.src = track.audio_url;
    }
    ensureAnalyser();
    try {
      await el.play();
    } catch {
      errorMsg.value = '无法自动播放，请再次点击播放按钮';
    }
  }

  /** 播放/暂停切换 */
  async function togglePlay(): Promise<void> {
    if (playlist.value.length === 0) {
      await loadPlaylist(true);
      if (playlist.value.length === 0) return;
    }
    if (currentIndex.value === -1) {
      await playTrackAt(0);
      return;
    }
    const el = ensureAudio();
    if (!el.src && currentTrack.value) {
      el.src = currentTrack.value.audio_url;
    }
    ensureAnalyser();
    if (el.paused) {
      try {
        await el.play();
      } catch {
        errorMsg.value = '浏览器限制自动播放，请重试';
      }
    } else {
      el.pause();
    }
  }

  function stop(): void {
    if (!audioEl) return;
    audioEl.pause();
    audioEl.currentTime = 0;
    currentTime.value = 0;
  }

  function nextTrack(): void {
    if (playlist.value.length === 0) return;
    const next = (currentIndex.value + 1) % playlist.value.length;
    void playTrackAt(next);
  }

  function prevTrack(): void {
    if (playlist.value.length === 0) return;
    const prev = (currentIndex.value - 1 + playlist.value.length) % playlist.value.length;
    void playTrackAt(prev);
  }

  function seek(seconds: number): void {
    const el = ensureAudio();
    if (Number.isFinite(seconds) && seconds >= 0) {
      el.currentTime = Math.min(seconds, duration.value || seconds);
      currentTime.value = el.currentTime;
    }
  }

  function setVolume(val: number): void {
    const clamped = Math.max(0, Math.min(1, val));
    volume.value = clamped;
    if (audioEl) {
      audioEl.volume = clamped;
    }
  }

  function toggleLoopMode(): void {
    loopMode.value = loopMode.value === 'all' ? 'one' : 'all';
  }

  function toggleDesktopLyrics(): void {
    showDesktopLyrics.value = !showDesktopLyrics.value;
  }

  /**
   * 拖拽本地音频文件直接播放（使用 ObjectURL，零服务器流量）
   */
  function addLocalFiles(files: FileList | File[]): void {
    let firstAddedIdx = -1;
    for (const file of Array.from(files)) {
      const okType =
        /\.(mp3|ogg|wav|m4a|flac)$/i.test(file.name) || file.type.startsWith('audio/');
      if (!okType) continue;
      const objectUrl = URL.createObjectURL(file);
      localObjectUrls.push(objectUrl);
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      const localTrack: TrackItem = {
        id: -Date.now() - Math.floor(Math.random() * 1000),
        title: cleanName,
        artist: '本地文件 (零流量)',
        audio_url: objectUrl,
        lrc_content: `[00:00.00]正在播放本地文件：${cleanName}\n[00:04.00]使用 URL.createObjectURL 直连播放，不消耗服务器带宽`,
        sort_order: 9999,
        isLocal: true
      };
      playlist.value.push(localTrack);
      if (firstAddedIdx === -1) {
        firstAddedIdx = playlist.value.length - 1;
      }
    }

    if (firstAddedIdx !== -1) {
      void playTrackAt(firstAddedIdx);
    } else {
      errorMsg.value = '仅支持拖入 MP3 / OGG / WAV 等音频文件';
    }
  }

  /** 获取当前帧频谱数据（0–255） */
  function readSpectrum(target: Uint8Array<ArrayBuffer>): boolean {
    if (!analyser || !isPlaying.value) return false;
    analyser.getByteFrequencyData(target);
    return true;
  }

  return {
    playlist,
    currentIndex,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    loopMode,
    showDesktopLyrics,
    errorMsg,
    lyrics,
    currentLyricIndex,
    currentLyricText,
    nextLyricText,
    loadPlaylist,
    playTrackAt,
    togglePlay,
    stop,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleLoopMode,
    toggleDesktopLyrics,
    addLocalFiles,
    readSpectrum
  };
});
