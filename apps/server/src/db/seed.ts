/**
 * 首次启动自动初始化脚本（Seed）
 * 所有写入均具备幂等性：仅在对应表为空时写入演示数据，避免重启覆盖用户内容。
 * 同时在本地自动生成一段轻量级柔和正弦旋律 WAV 文件作为千千静听默认曲目，确保零外网开箱即响。
 */
import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { hashPassword } from '../utils/crypto';
import { getDb } from './index';

/**
 * 生成一段轻量级的怀旧合成旋律 WAV 文件（8kHz、8-bit、单声道、约 16 秒，文件约 128KB）
 * 目的：在无外网环境与零外部图床/音频链接约束下，让千千静听开箱即可播放并驱动真实频谱动画。
 */
function ensureDemoWavFile(): string {
  const filename = 'xp-bliss-demo.wav';
  const filePath = path.join(config.uploadDir, filename);
  if (fs.existsSync(filePath)) {
    return `/uploads/${filename}`;
  }

  fs.mkdirSync(config.uploadDir, { recursive: true });

  const sampleRate = 8000;
  // 简易 C 大调怀旧分解和弦旋律（频率 Hz + 持续拍数）
  const notes: Array<[number, number]> = [
    // 第 1 小节：C4 - E4 - G4 - C5
    [261.63, 1], [329.63, 1], [392.0, 1], [523.25, 1],
    // 第 2 小节：A3 - C4 - E4 - A4
    [220.0, 1], [261.63, 1], [329.63, 1], [440.0, 1],
    // 第 3 小节：F3 - A3 - C4 - F4
    [174.61, 1], [220.0, 1], [261.63, 1], [349.23, 1],
    // 第 4 小节：G3 - B3 - D4 - G4
    [196.0, 1], [246.94, 1], [293.66, 1], [392.0, 1],
    // 第 5 小节：E4 - G4 - C5 - E5
    [329.63, 1], [392.0, 1], [523.25, 1], [659.25, 1],
    // 第 6 小节：D4 - F4 - A4 - D5
    [293.66, 1], [349.23, 1], [440.0, 1], [587.33, 1],
    // 第 7 小节：C4 - E4 - G4 - B4
    [261.63, 1], [329.63, 1], [392.0, 1], [493.88, 1],
    // 第 8 小节：G4 - E4 - C4（渐弱收尾）
    [392.0, 1], [329.63, 1], [261.63, 2]
  ];

  const beatSeconds = 0.5;
  const totalSamples = Math.floor(
    notes.reduce((sum, [, beats]) => sum + beats * beatSeconds, 0) * sampleRate
  );

  // 标准 44 字节 RIFF/WAVE PCM 文件头
  const buffer = Buffer.alloc(44 + totalSamples);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + totalSamples, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM fmt chunk length
  buffer.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  buffer.writeUInt16LE(1, 22); // NumChannels = 1 (Mono)
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate, 28); // ByteRate = sampleRate * 1 * 8 / 8
  buffer.writeUInt16LE(1, 32); // BlockAlign
  buffer.writeUInt16LE(8, 34); // BitsPerSample = 8-bit unsigned PCM
  buffer.write('data', 36);
  buffer.writeUInt32LE(totalSamples, 40);

  let sampleOffset = 0;
  for (const [freq, beats] of notes) {
    const noteSamples = Math.floor(beats * beatSeconds * sampleRate);
    for (let i = 0; i < noteSamples && sampleOffset < totalSamples; i++, sampleOffset++) {
      const t = i / sampleRate;
      const progress = i / noteSamples;
      // 柔和的起音与指数衰减包络，听感接近电钢琴/八音盒
      const attack = Math.min(1, progress * 18);
      const decay = Math.exp(-progress * 3.2);
      const env = attack * decay;
      // 基频 + 轻微二次/三次泛音让频谱柱跃动更丰富
      const wave =
        Math.sin(2 * Math.PI * freq * t) * 0.62 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.24 +
        Math.sin(2 * Math.PI * freq * 3 * t) * 0.14;
      const pcm = Math.max(0, Math.min(255, Math.round(128 + wave * env * 86)));
      buffer.writeUInt8(pcm, 44 + sampleOffset);
    }
  }

  fs.writeFileSync(filePath, buffer);
  return `/uploads/${filename}`;
}

/**
 * 执行全部表的首次种子数据填充
 */
export function runSeed(): void {
  const db = getDb();

  // 1. 初始化默认管理员账号
  const adminCount = (db.prepare('SELECT COUNT(*) as c FROM admin_auth').get() as { c: number }).c;
  if (adminCount === 0) {
    const hash = hashPassword(config.defaultAdminPassword);
    db.prepare('INSERT INTO admin_auth (username, password_hash) VALUES (?, ?)').run(
      config.defaultAdminUsername,
      hash
    );
    console.warn(
      `[SEED] 已创建默认管理员账号: ${config.defaultAdminUsername} / ${config.defaultAdminPassword} —— 生产环境请务必通过环境变量修改密码！`
    );
  }

  // 2. 初始化示例博客文章（2 篇已发布 + 1 条回收站碎碎念）
  const postCount = (db.prepare('SELECT COUNT(*) as c FROM posts').get() as { c: number }).c;
  if (postCount === 0) {
    const now = Date.now();
    const t1 = new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString();
    const t2 = new Date(now - 1 * 24 * 60 * 60 * 1000).toISOString();
    const t3 = new Date(now - 6 * 60 * 60 * 1000).toISOString();

    const insertPost = db.prepare(`
      INSERT INTO posts (slug, title, content_md, summary, tags_json, status, views, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertPost.run(
      'welcome-to-xp-web-os',
      '欢迎来到 XP Web OS：在浏览器中重逢 2001 年的蓝天草地',
      `# 欢迎来到 XP Web OS

按下电源键，熟悉的蓝天白云与翠绿山坡缓缓铺满屏幕——这不是虚拟机，而是一个跑在 **Debian 13 + Fastify + SQLite + Vue 3** 上的轻量级全栈复古个人博客。

## 你可以在这台“电脑”里做什么？

- **我的文档**：按标签、按月归档和实时关键词搜索浏览全部文章，支持图标与详情双视图切换。
- **写字板**：外壳保留 XP Luna 经典蓝框，正文采用现代舒适排版与代码高亮；登录后可原地切换编辑，甚至直接拖入图片上传。
- **千千静听**：金属银蓝面板 + Web Audio 实时绿色频谱柱 + 桌面穿透式滚动歌词，把本地 MP3/OGG/WAV 拖进来也能直接听。
- **扫雷**：完整复刻初/中/高三难度，支持首击保底、BFS 展开、Chord 快捷探测与服务端防作弊全站英雄榜。
- **MSN 与画图板**：基于原生 SSE 的实时聊天留言墙，以及带扫描线油漆桶和 15 步撤销的复古画图板，画完一键“贴到留言墙”！
- **瑞星小狮子**：就蹲在右下角打呼噜，点它一下会打喷嚏并随机推荐一篇文章，右键可以送它回窝休息。

## 为什么不依赖重型组件？

为了在 **2核 2G 内存、1–5 Mbps 小带宽** 的小服务器上长期稳定运行，整个站点遵循“克制即优雅”的原则：

\`\`\`bash
# 查看生产进程常驻内存（通常稳定在 45MB–75MB）
systemctl status xp-blog
\`\`\`

| 层级 | 选型 | 理由 |
| --- | --- | --- |
| 数据库 | SQLite (WAL) | 单文件免运维，零额外守护进程 |
| 后端 | Fastify + Node.js | 低开销、高吞吐、原生 SSE |
| 前端 | Vue 3 + Vite + xp.css | 全部内置软件异步懒加载 |
| 资产 | 本地 SVG + Web Audio | 零外链失效，首屏秒开 |

> 提示：点击左下角 **开始 → 管理员登录**（默认账号 \`admin\` / \`xpblog123\`）即可解锁桌面右键“新建文章”、写字板原地编辑以及独立的 \`/admin\` 全屏后台。
`,
      '按下电源键，在浏览器中重逢 2001 年的蓝天草地，体验全功能可交互的 Windows XP 复古个人博客系统。',
      JSON.stringify(['随笔', 'XP Web OS', '建站日志']),
      'published',
      128,
      t2,
      t2
    );

    insertPost.run(
      'build-low-memory-fullstack-blog-on-debian13',
      '如何在 2 核 2G 小内存 Debian 13 上打造百兆级全栈博客',
      `# 小内存全栈博客实践指南

很多人一想到全栈博客就顺手起一套 Docker Compose + MySQL + Redis + Socket.io，结果还没写入第一篇文章，2GB 内存就已经见底了。

## 1. 给 SQLite 开启黄金 PRAGMA

对于读多写少的个人博客与留言板，开启 WAL 模式后的 SQLite 性能完全绰绰有余：

\`\`\`ts
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('cache_size = -8000'); // 限制页缓存在约 8MB
db.pragma('busy_timeout = 5000');
\`\`\`

## 2. 用原生 SSE 替代 Socket.io

对于 MSN 留言板和在线人数统计，数据流主要是「服务端推送 + 普通 HTTP POST 发言」。用 Fastify 的 \`reply.hijack()\` 实现原生 SSE 只需几十行代码，零协议握手开销，而且在 Caddy 里只需加上：

\`\`\`caddyfile
handle /api/msn/stream {
    reverse_proxy 127.0.0.1:3001 {
        flush_interval -1
    }
}
\`\`\`

## 3. 安全与防刷同样不能省

- **密码哈希**：使用原生 \`crypto.scrypt\` + 随机盐 + \`timingSafeEqual\`。
- **上传校验**：不仅检查后缀，更校验真实 **Magic Bytes** 文件头与体积上限。
- **扫雷防作弊**：发牌时生成一次性内存 \`sessionId\`，按服务端耗时拦截外挂成绩。

## 4. 后台进程护栏

在 \`systemd\` 中加入 \`--max-old-space-size=256\` 与 \`MemoryMax=350M\`，配合每晚 \`backup-sqlite.sh\` 在线热备并保留 14 天，既省心又安心。
`,
      '告别 Docker、MySQL 与 Redis 的内存焦虑，分享用 Fastify、SQLite WAL、原生 SSE 与 Caddy 打造低内存全栈博客的实战经验。',
      JSON.stringify(['技术', 'Debian 13', 'SQLite', '性能优化']),
      'published',
      94,
      t1,
      t1
    );

    insertPost.run(
      'midnight-ramblings-draft',
      '半夜重构 CSS 时的一点碎碎念（废稿）',
      `# 凌晨两点的碎碎念

本来只是想给 XP 窗口标题栏微调 1 像素的高光边框，结果一不小心把整个任务栏的阴影、开始菜单的橘黄色悬停条和瑞星小狮子的打喷嚏帧动画全部重画了一遍……

算了，这张废稿就先躺在回收站里吧，哪天想起来再从回收站恢复成正式随笔。

- [x] 把所有外部图片替换成本地 SVG
- [x] 用 Web Audio API 合成经典叮咚提示音
- [ ] 早点睡觉（大概明天再说）
`,
      '关于调整 1 像素 XP 标题栏边框却顺手重画了一整套桌面挂件的深夜记录。',
      JSON.stringify(['碎碎念', '日常']),
      'trash',
      17,
      t3,
      t3
    );

    console.info('[SEED] 已写入 2 篇示例文章与 1 条回收站碎碎念');
  }

  // 3. 初始化示例 IE6 友链与书签
  const linkCount = (db.prepare('SELECT COUNT(*) as c FROM links').get() as { c: number }).c;
  if (linkCount === 0) {
    const insertLink = db.prepare(`
      INSERT INTO links (title, url, description, category, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertLink.run('Vue 3 官方文档', 'https://cn.vuejs.org/', '渐进式 JavaScript 框架中文文档', '技术收藏', 10);
    insertLink.run('Fastify 高性能框架', 'https://fastify.dev/', '低开销、插件化的 Node.js Web 框架', '开源社区', 20);
    insertLink.run('SQLite 官方文档', 'https://www.sqlite.org/docs.html', '全球部署最广泛的嵌入式关系型数据库', '友情链接', 30);
    console.info('[SEED] 已写入 3 条示例 IE6 友链');
  }

  // 4. 初始化千千静听默认曲目 + 本地合成 WAV 音频 + 同步 LRC 歌词
  const demoAudioUrl = ensureDemoWavFile();
  const trackCount = (db.prepare('SELECT COUNT(*) as c FROM tracks').get() as { c: number }).c;
  if (trackCount === 0) {
    const demoLrc = `[00:00.00]Bliss 2001 (XP 怀旧合成旋律)
[00:01.80]蓝天与翠绿丘陵正在缓缓展开
[00:04.20]无需外部图床，也无需加载冗长音频
[00:06.60]本地合成 WAV 正在驱动经典绿色频谱
[00:09.00]你也可以直接把 MP3 / OGG / WAV 拖进来
[00:11.60]点击左下角关闭窗口，音乐依然不会中断
[00:14.00]愿这段旋律带回 2001 年的午后微风`;

    db.prepare(`
      INSERT INTO tracks (title, artist, audio_url, lrc_content, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `).run('Bliss 2001 (XP 怀旧旋律)', 'XP Web OS 内置合成', demoAudioUrl, demoLrc, 10);
    console.info('[SEED] 已写入 1 条带 LRC 歌词的示例曲目');
  }

  // 5. 初始化欢迎 MSN 留言
  const msgCount = (db.prepare('SELECT COUNT(*) as c FROM messages').get() as { c: number }).c;
  if (msgCount === 0) {
    db.prepare(`
      INSERT INTO messages (nickname, avatar_id, content, is_admin, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      '站长',
      'msn-blue',
      '欢迎光临 XP Web OS 留言板！这里基于原生 SSE 实时推送，你可以换个复古头像打声招呼，或者去画图板画一幅涂鸦贴到墙上～',
      1,
      new Date().toISOString()
    );
    console.info('[SEED] 已写入 1 条欢迎 MSN 留言');
  }

  // 6. 初始化暴风影音精选怀旧片单（4 条已核验真实可播的 Bilibili / YouTube 视频）
  const videoCount = (db.prepare('SELECT COUNT(*) as c FROM videos').get() as { c: number }).c;
  if (videoCount === 0) {
    const insertVideo = db.prepare(`
      INSERT INTO videos (title, source_type, video_url, description, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertVideo.run(
      'Windows XP 经典开关机音乐（4K）',
      'bilibili',
      'https://www.bilibili.com/video/BV1TT4y1f7yt',
      '重温各个版本 Windows XP 的经典开机与关机音效，瞬间梦回 2001。',
      10
    );
    insertVideo.run(
      'Windows XP 首次开机 OOBE 欢迎 BGM',
      'bilibili',
      'https://www.bilibili.com/video/BV1Tt4y1B7xD',
      '安装完系统后首次进入引导界面的那段空灵音乐（title.wma）。',
      20
    );
    insertVideo.run(
      '漫游 Windows XP 经典引导动画完整版',
      'bilibili',
      'https://www.bilibili.com/video/BV1kv41117Sj',
      '千禧年初最具时代感的官方系统漫游宣传片完整收录。',
      30
    );
    insertVideo.run(
      'Windows XP Welcome Music (YouTube)',
      'youtube',
      'https://www.youtube.com/watch?v=SKricIeeru0',
      'YouTube 原版高清收录的 Windows XP 欢迎音乐。',
      40
    );
    console.info('[SEED] 已写入 4 条暴风影音精选怀旧视频');
  }

  // 7. 初始化文章底部示例 BBS 评论
  const commentCount = (db.prepare('SELECT COUNT(*) as c FROM post_comments').get() as { c: number }).c;
  if (commentCount === 0) {
    const firstPost = db
      .prepare("SELECT id FROM posts WHERE slug = 'welcome-to-xp-web-os' LIMIT 1")
      .get() as { id: number } | undefined;
    if (firstPost) {
      db.prepare(`
        INSERT INTO post_comments (post_id, nickname, avatar_id, content, is_admin, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        firstPost.id,
        '站长',
        'msn-cat',
        '欢迎在本文下方点个赞或留下你的复古回忆～试试桌面右键「属性」切换橄榄绿/金属银主题，或者双击打开 cmd.exe 输入 neofetch！',
        1,
        new Date().toISOString()
      );
      console.info('[SEED] 已写入 1 条示例文章评论');
    }
  }
}
