/**
 * 前端类型化 API 客户端
 * 统一携带 HttpOnly 会话 Cookie（credentials: 'include'），并提供规范化的中文错误提示。
 */

/** 文章状态枚举 */
export type PostStatus = 'published' | 'draft' | 'trash';

/** 博客文章 DTO */
export interface PostItem {
  id: number;
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  status: PostStatus;
  views: number;
  likes: number;
  created_at: string;
  updated_at: string;
  content_md?: string;
}

export interface PostComment {
  id: number;
  post_id: number;
  nickname: string;
  avatar_id: string;
  content: string;
  is_admin: number;
  created_at: string;
  post_title?: string;
  post_slug?: string;
}

export type VideoSourceType = 'bilibili' | 'youtube' | 'url';

export interface VideoItem {
  id: number;
  title: string;
  source_type: VideoSourceType;
  video_url: string;
  description: string;
  sort_order: number;
}

export interface TagStat {
  name: string;
  count: number;
}

export interface MonthStat {
  month: string;
  count: number;
}

export interface PostsListResponse {
  items: PostItem[];
  tags: TagStat[];
  months: MonthStat[];
}

export interface TrackItem {
  id: number;
  title: string;
  artist: string;
  audio_url: string;
  lrc_content: string;
  sort_order: number;
  /** 本地拖拽播放的临时对象标记 */
  isLocal?: boolean;
}

export interface LinkItem {
  id: number;
  title: string;
  url: string;
  description: string;
  category: string;
  sort_order: number;
}

export interface MsnMessage {
  id: number;
  nickname: string;
  avatar_id: string;
  content: string;
  is_admin: number;
  created_at: string;
}

export interface PaintingItem {
  id: number;
  author: string;
  title: string;
  image_url: string;
  width: number;
  height: number;
  created_at: string;
}

export type MinesweeperDifficulty = 'easy' | 'medium' | 'hard';

export interface MinesweeperScore {
  id: number;
  nickname: string;
  difficulty: MinesweeperDifficulty;
  duration_ms: number;
  created_at: string;
}

export interface SystemStats {
  sampledAt: string;
  platform: string;
  release: string;
  arch: string;
  hostname: string;
  cpuModel: string;
  cpuCores: number;
  cpuUsagePercent: number;
  loadAvg: [number, number, number];
  uptimeSeconds: number;
  memory: {
    totalBytes: number;
    freeBytes: number;
    usedBytes: number;
    usagePercent: number;
  };
  processMemory: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    externalBytes: number;
  };
  onlineCount: number;
}

/** 通用 JSON 请求封装 */
async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include'
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `请求失败 (${res.status})`;
    throw new Error(errMsg);
  }

  return data as T;
}

export const api = {
  // === 认证 ===
  authMe: () => request<{ authenticated: boolean; user: { id: number; username: string } | null }>('/api/auth/me'),
  login: (username: string, password: string) =>
    request<{ ok: boolean; user: { id: number; username: string } }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // === 文章 ===
  getPosts: (params: {
    status?: PostStatus | 'all';
    tag?: string;
    q?: string;
    month?: string;
    sort?: string;
    includeContent?: boolean;
  } = {}) => {
    const sp = new URLSearchParams();
    if (params.status) sp.set('status', params.status);
    if (params.tag) sp.set('tag', params.tag);
    if (params.q) sp.set('q', params.q);
    if (params.month) sp.set('month', params.month);
    if (params.sort) sp.set('sort', params.sort);
    if (params.includeContent) sp.set('includeContent', '1');
    const qs = sp.toString();
    return request<PostsListResponse>(`/api/posts${qs ? `?${qs}` : ''}`);
  },
  getRandomPost: () => request<{ item: PostItem | null }>('/api/posts/random'),
  getPostBySlug: (slug: string, preview = false) =>
    request<{ item: PostItem }>(`/api/posts/${encodeURIComponent(slug)}${preview ? '?preview=1' : ''}`),
  createPost: (payload: {
    title: string;
    slug?: string;
    content_md: string;
    summary?: string;
    tags?: string[] | string;
    status?: PostStatus;
  }) => request<{ item: PostItem }>('/api/posts', { method: 'POST', body: JSON.stringify(payload) }),
  updatePost: (
    id: number,
    payload: Partial<{
      title: string;
      slug: string;
      content_md: string;
      summary: string;
      tags: string[] | string;
      status: PostStatus;
    }>
  ) => request<{ item: PostItem }>(`/api/posts/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deletePost: (id: number, hard = false) =>
    request<{ ok: boolean; mode: 'soft' | 'hard' }>(`/api/posts/${id}${hard ? '?hard=1' : ''}`, {
      method: 'DELETE'
    }),
  uploadBlogImage: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ url: string }>('/api/uploads/image', { method: 'POST', body: fd });
  },

  // === 千千静听 ===
  getTracks: () => request<{ items: TrackItem[] }>('/api/tracks'),
  createTrack: (payload: Omit<TrackItem, 'id' | 'isLocal'>) =>
    request<{ item: TrackItem }>('/api/tracks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTrack: (id: number, payload: Partial<Omit<TrackItem, 'id' | 'isLocal'>>) =>
    request<{ item: TrackItem }>(`/api/tracks/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteTrack: (id: number) => request<{ ok: boolean }>(`/api/tracks/${id}`, { method: 'DELETE' }),

  // === 扫雷 ===
  startMinesweeper: (difficulty: MinesweeperDifficulty) =>
    request<{ sessionId: string; difficulty: MinesweeperDifficulty; startedAt: number }>(
      '/api/minesweeper/start',
      { method: 'POST', body: JSON.stringify({ difficulty }) }
    ),
  getMinesweeperScores: (difficulty?: MinesweeperDifficulty) =>
    request<{
      items?: MinesweeperScore[];
      boards?: Record<MinesweeperDifficulty, MinesweeperScore[]>;
    }>(`/api/minesweeper/scores${difficulty ? `?difficulty=${difficulty}` : ''}`),
  submitMinesweeperScore: (sessionId: string, nickname: string) =>
    request<{ item: MinesweeperScore; rank: number }>('/api/minesweeper/scores', {
      method: 'POST',
      body: JSON.stringify({ sessionId, nickname })
    }),

  // === MSN 留言板 ===
  getMsnMessages: () => request<{ items: MsnMessage[] }>('/api/msn/messages'),
  sendMsnMessage: (payload: { nickname: string; avatar_id: string; content: string }) =>
    request<{ item: MsnMessage }>('/api/msn/messages', { method: 'POST', body: JSON.stringify(payload) }),
  deleteMsnMessage: (id: number) => request<{ ok: boolean }>(`/api/msn/messages/${id}`, { method: 'DELETE' }),

  // === 画图涂鸦 ===
  getPaintings: () => request<{ items: PaintingItem[] }>('/api/paintings'),
  uploadPainting: (blob: Blob, author: string, title: string, width: number, height: number) => {
    const fd = new FormData();
    fd.append('author', author);
    fd.append('title', title);
    fd.append('width', String(width));
    fd.append('height', String(height));
    const ext = blob.type === 'image/webp' ? 'webp' : 'png';
    fd.append('file', blob, `painting.${ext}`);
    return request<{ item: PaintingItem }>('/api/paintings', { method: 'POST', body: fd });
  },
  deletePainting: (id: number) => request<{ ok: boolean }>(`/api/paintings/${id}`, { method: 'DELETE' }),

  // === IE6 友链 ===
  getLinks: () => request<{ items: LinkItem[] }>('/api/links'),
  createLink: (payload: Omit<LinkItem, 'id'>) =>
    request<{ item: LinkItem }>('/api/links', { method: 'POST', body: JSON.stringify(payload) }),
  updateLink: (id: number, payload: Partial<Omit<LinkItem, 'id'>>) =>
    request<{ item: LinkItem }>(`/api/links/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteLink: (id: number) => request<{ ok: boolean }>(`/api/links/${id}`, { method: 'DELETE' }),

  // === 系统探针 ===
  getSystemStats: () => request<SystemStats>('/api/system/stats'),

  // === 文章点赞与 BBS 评论 ===
  likePost: (id: number) => request<{ likes: number }>(`/api/posts/${id}/like`, { method: 'POST' }),
  getPostComments: (postId: number) => request<{ items: PostComment[] }>(`/api/posts/${postId}/comments`),
  addPostComment: (postId: number, payload: { nickname: string; avatar_id: string; content: string }) =>
    request<{ item: PostComment }>(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  getAllComments: () => request<{ items: PostComment[] }>('/api/comments'),
  deleteComment: (id: number) => request<{ ok: boolean }>(`/api/comments/${id}`, { method: 'DELETE' }),

  // === 暴风影音片单 ===
  getVideos: () => request<{ items: VideoItem[] }>('/api/videos'),
  createVideo: (payload: Omit<VideoItem, 'id'>) =>
    request<{ item: VideoItem }>('/api/videos', { method: 'POST', body: JSON.stringify(payload) }),
  updateVideo: (id: number, payload: Partial<Omit<VideoItem, 'id'>>) =>
    request<{ item: VideoItem }>(`/api/videos/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteVideo: (id: number) => request<{ ok: boolean }>(`/api/videos/${id}`, { method: 'DELETE' })
};
