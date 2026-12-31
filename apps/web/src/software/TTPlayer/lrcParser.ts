/**
 * .lrc 同步歌词解析器
 * 支持标准 [mm:ss.xx] / [mm:ss.xxx] 时间标签及同一行多时间戳格式。
 */

export interface LyricLine {
  /** 歌词出现时间（秒） */
  time: number;
  text: string;
}

const TIME_TAG_RE = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

/**
 * 将 .lrc 原文解析为按时间升序排列的歌词数组
 */
export function parseLrc(raw: string): LyricLine[] {
  if (!raw || !raw.trim()) return [];
  const lines: LyricLine[] = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    const text = rawLine.replace(TIME_TAG_RE, '').trim();
    if (!text) continue;

    let match: RegExpExecArray | null;
    TIME_TAG_RE.lastIndex = 0;
    while ((match = TIME_TAG_RE.exec(rawLine)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracStr = match[3] || '0';
      const frac = Number(fracStr) / Math.pow(10, fracStr.length);
      lines.push({
        time: minutes * 60 + seconds + frac,
        text
      });
    }
  }

  lines.sort((a, b) => a.time - b.time);
  return lines;
}

/**
 * 根据当前播放秒数定位当前歌词行索引（无匹配时返回 -1）
 */
export function findCurrentLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (currentTime >= lines[i].time) {
      idx = i;
    } else {
      break;
    }
  }
  return idx;
}
