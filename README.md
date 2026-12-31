<div align="center">

# 🪟 Bliss Blog

**一台运行在浏览器里的千禧年私人电脑 — 轻量动态 Windows XP 风格个人博客（XP Web OS）**

![Vue 3](https://img.shields.io/badge/Vue-3.x-4FC08D?style=flat-square&logo=vue.js&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20%2B%20%2F%2022_LTS-339933?style=flat-square&logo=node.js&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WAL-003B57?style=flat-square&logo=sqlite&logoColor=white)
![RAM](https://img.shields.io/badge/RAM-~55MB-blue?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)

[项目特色](#-项目特色) · [内置软件](#-内置桌面软件) · [项目结构](#-项目结构) · [本地开发](#-本地开发) · [生产部署](#-debian-13-生产部署) · [开源协议](#-开源协议与免责声明)

</div>

![Bliss Blog Desktop Preview](./docs/preview.png)

## ✨ 项目特色

**Bliss Blog** 拒绝千篇一律的“顶部导航 + 文章时间流”博客模板，也不愿为了复古视觉牺牲写文章的效率。它将动态全栈博客与经典千禧年软件装进了一个轻量级 Web 桌面中：

- **复古外壳 + 现代阅读内核**：还原 Windows XP 的真实壁纸、经典位图图标、渐变标题栏、窗口拖拽缩放与任务栏托盘；文章正文采用现代舒适排版、代码高亮与目录导航。
- **开机欢迎屏 + 关机灰度特效 + 三主题换肤**：首次访问 `/` 播放经典黑底加载条与「欢迎使用」画面（点击/按键可跳过，带 Web Audio 合成开机和弦）；点击「开始 → 关闭计算机」后桌面平滑褪色变黑白，彩色弹窗支持待机（进屏保）、关闭与重启；支持 **默认蓝 / 橄榄绿 / 经典银** 三套 XP 主题即时切换。
- **双写作入口 + URL 深链接**：`/` 首次进入保持纯净桌面（不自动弹出「我的文档」）；分享 `/post/:slug` 链接时自动打开并置顶对应文章的写字板窗口（焦点切换时自动 `router.replace`）。既可桌面登录后原地编辑，也提供独立清爽的全屏后台 `/admin`（7 大管理模块）。
- **按需懒加载 + 移动端降级**：全部 12 个桌面软件均通过 `defineAsyncComponent` 独立分包，`highlight.js` 按需注册语言；视口 `< 768px` 自动切换为单窗口全屏模式，保留 XP 风格且不遮挡阅读。
- **极致省资源**：无需 Docker、MySQL、Redis 或 Socket.io，单进程 Node.js + SQLite WAL 在 **2核 2G 内存、1–5 Mbps 小带宽** 的 Debian 13 服务器上实测后端常驻内存约 **55 MB**（远低于 100 MB 目标）。

---

## 💻 内置桌面软件

| 图标与名称 | 对应功能 | 核心亮点 |
| :--- | :--- | :--- |
| 📁 **我的文档** | 博客列表与搜索 | 仿 XP 左侧蓝色任务面板，支持标签筛选、按月归档、实时搜索、图标/详情双视图与排序 |
| 📝 **写字板** | 文章阅读 & 桌面编辑 | 现代 Markdown 排版、按需代码高亮与一键复制、目录 TOC、阅读量统计；管理员原地编辑拖贴传图；文末带**点赞与复古 BBS 评论区** |
| 🎧 **千千静听** | 音乐播放器 | 全局后台不中断 `<audio>`、Web Audio 绿色分段频谱 + 峰值下落、点击穿透桌面悬浮 `.lrc` 歌词、支持拖拽本地音频零流量播放 |
| 🎬 **暴风影音** | 怀旧影院 | 嵌入式播放 Bilibili / YouTube / 外部直链精选片单，支持折叠片单栏、原站直达与临时粘贴 BV 号/链接直接播映 |
| 💣 **扫雷** | 经典排雷 + 英雄榜 | 初/中/高三难度、首击保底、BFS 空白展开、插旗/问号、左右键同按/中键快速探测、服务端一次性 `sessionId` 防作弊 Top 20 榜 |
| 💬 **MSN 留言板** | 实时聊天与留言 | 8 款复古头像、站长徽章、原生 SSE 实时推送与在线人数统计；窗口未聚焦时弹出任务栏 XP 淡黄色气泡提醒 |
| 🎨 **画图** | 访客涂鸦画廊 | 多粗细画笔、直线、矩形、橡皮擦、扫描线油漆桶、28 色色板、15 步撤销；导出 WebP（≤200KB）直接贴入留言画廊 |
| ⌨️ **命令提示符** | `cmd.exe` 极客彩蛋 | 支持 `help`、`dir`、`open`、`cat`、`neofetch`（实时探针）、`music`、`theme`、`screensaver`、`ping`、`matrix` 代码雨与 `bsod` 蓝屏彩蛋 |
| 🖥️ **显示属性** | 主题换肤 & 屏保 | 实时预览切换默认蓝/橄榄绿/经典银三套 XP 主题；内置星空穿越、3D 变幻线、弹跳 XP 徽标 3 种全屏 Canvas 屏保 |
| 🖥 **我的电脑** | 关于我 + 服务器探针 | 仿系统属性弹窗，每 5 秒轮询后端快照展示主机运行时间、CPU 占用、系统内存与 Node 进程内存 |
| 🗑️ **回收站** | 废稿与碎碎念 | 展示 `status = 'trash'` 的废稿与日常碎碎念，双击写字板阅读，管理员可一键还原或彻底删除 |
| 🌐 **IE6 浏览器** | 友链与书签收藏 | 还原复古菜单、工具栏与伪地址栏，按分类展示数据库中的友情链接与个人收藏 |
| 🦁 **瑞星小狮子** | 桌面互动挂件 | 6 态原版透明 APNG 动图（打呼噜、互动、头顶拎起自由拖拽、放大镜杀毒、吃虫子、挥手告别），点击随机推荐文章，支持位置记忆与右键隐藏 |

---

## 🛠️ 技术栈

- **前端 (`apps/web`)**：Vue 3 + TypeScript + Vite 6 + Pinia + Vue Router + `xp.css` + `markdown-it` + `highlight.js/lib/core`
- **后端 (`apps/server`)**：Node.js（兼容 v20 / 推荐 v22 LTS）+ TypeScript + Fastify 5 + SQLite（`better-sqlite3`, WAL 模式）+ 原生 SSE + `crypto.scrypt`
- **基础设施 (`deploy/`)**：Debian 13 + Caddy（自动 HTTPS / zstd & gzip / SSE 零缓冲反代 / `/uploads` 静态直出）+ 原生 `systemd`

---

## 📂 项目结构

```text
bliss-blog/
├── apps/
│   ├── web/                    # Vue 3 前端（构建后为纯静态文件）
│   │   └── src/
│   │       ├── assets/         # 本地 Bliss 壁纸、XP/千千静听 PNG 图标、瑞星小狮子 APNG
│   │       ├── os/             # 桌面、任务栏、窗口壳、Pinia 窗口管理器、开机/关机/屏保/蓝屏覆盖层
│   │       ├── software/       # 12 款按需懒加载内置桌面软件
│   │       ├── widgets/        # 瑞星小狮子挂件
│   │       └── views/          # XP 桌面主视图与 /admin 独立后台（7 大管理模块）
│   └── server/                 # Node.js + Fastify + SQLite 后端
│       ├── src/                # db(WAL/9表/幂等迁移)、middleware、services(SSE/探针/RSS/防作弊)、routes
│       └── data/               # 运行时持久化目录（xp-blog.db 与 uploads/，已忽略提交）
├── deploy/                     # Debian 13 部署模板（Caddyfile / xp-blog.service / backup-sqlite.sh）
├── .env.example                # 环境变量模板（与 config.ts 一一对应）
├── LICENSE                     # MIT License（仅适用于源代码）
├── pnpm-workspace.yaml
└── package.json
```

---

## 🚀 本地开发

### 环境要求
- **Node.js** `>= 20.0.0`（生产推荐 `22 LTS`）
- **pnpm** `>= 10.0.0`

### 启动步骤

```bash
# 1. 克隆仓库
git clone https://github.com/1851951314/bliss-blog.git
cd bliss-blog

# 2. 安装依赖
pnpm install

# 3. （可选）创建根目录环境变量文件，未创建时后端内置开发默认值
cp .env.example .env

# 4. 并行启动前后端开发服务（后端 :3001，前端 :5173 自动代理 /api /uploads /rss.xml）
pnpm dev
```

其他常用命令：

```bash
pnpm typecheck   # 前后端全量 TypeScript 检查
pnpm build       # 生产构建（apps/server/dist + apps/web/dist）
pnpm start       # 启动生产后端
```

首次启动后端会自动在 `apps/server/data/` 下创建 `xp-blog.db`（9 张表：`posts`、`post_comments`、`messages`、`minesweeper_scores`、`paintings`、`tracks`、`videos`、`links`、`admin_auth`），并幂等写入初始数据（2 篇示例文章、1 条回收站碎碎念、1 条示例文章评论、3 条友链、1 条带 LRC 歌词与本地合成 WAV 音频 `xp-bliss-demo.wav` 的示例曲目、4 条暴风影音怀旧视频、1 条欢迎 MSN 留言及默认管理员 `admin` / `xpblog123`）。

- 桌面前台：`http://localhost:5173`
- 独立后台：`http://localhost:5173/admin`

### 环境变量说明（根目录 `.env`）

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | 运行环境（生产设为 `production`） |
| `HOST` | `0.0.0.0` | 后端监听地址（生产配合 Caddy 建议 `127.0.0.1`） |
| `PORT` | `3001` | 后端监听端口 |
| `DATA_DIR` | `apps/server/data` | SQLite 数据库与上传文件根目录 |
| `ADMIN_USERNAME` | `admin` | 首次 Seed 初始化管理员用户名 |
| `ADMIN_PASSWORD` | `xpblog123` | 首次 Seed 初始化管理员密码（**上线前务必修改！**） |
| `SESSION_SECRET` | 内置开发默认值 | HMAC-SHA256 会话 Cookie 签名密钥（**生产务必改为长随机串**） |
| `SITE_URL` | `http://localhost:5173` | 站点公网域名（用于生成 `/rss.xml` 文章链接） |
| `SITE_TITLE` | `Bliss Blog - XP Web OS 复古个人博客` | RSS 频道标题 |
| `SITE_DESC` | `轻量级、动态全栈 Windows XP 风格个人博客与复古桌面系统` | RSS 频道简介 |

---

## 📦 Debian 13 生产部署

面向 2核 2G 内存、40G 硬盘云服务器的推荐零容器部署流程（默认部署路径 `/opt/xp-blog`）：

### 1. 安装依赖并构建产物
```bash
sudo mkdir -p /opt/xp-blog
sudo chown -R $USER:$USER /opt/xp-blog
# 将仓库代码克隆或上传至 /opt/xp-blog 后：
cd /opt/xp-blog
pnpm install --frozen-lockfile
pnpm build
```

### 2. 配置生产环境变量与目录权限
```bash
cp /opt/xp-blog/.env.example /opt/xp-blog/.env
# 编辑 /opt/xp-blog/.env：设置 NODE_ENV=production、HOST=127.0.0.1、强密码 ADMIN_PASSWORD 与长随机 SESSION_SECRET
chmod 600 /opt/xp-blog/.env

sudo mkdir -p /opt/xp-blog/apps/server/data/uploads /opt/xp-blog/backups
sudo chown -R www-data:www-data /opt/xp-blog/apps/server/data /opt/xp-blog/backups
```

### 3. 配置 `systemd` 守护进程
将 [deploy/xp-blog.service](./deploy/xp-blog.service) 复制到 `/etc/systemd/system/`（已内置 `--max-old-space-size=256` 与 `MemoryMax=350M` 护栏，自动加载 `/opt/xp-blog/.env`）：

```bash
sudo cp /opt/xp-blog/deploy/xp-blog.service /etc/systemd/system/xp-blog.service
sudo systemctl daemon-reload
sudo systemctl enable --now xp-blog
sudo systemctl status xp-blog
```

### 4. 配置 Caddy 自动 HTTPS 与反向代理
将 [deploy/Caddyfile](./deploy/Caddyfile) 中的 `your-blog.example.com` 替换为你的真实域名并应用（已为 `/api/msn/stream` 与 `/api/*` 配置 `flush_interval -1` 避免 SSE 缓冲）：

```bash
sudo cp /opt/xp-blog/deploy/Caddyfile /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

### 5. 配置 SQLite 每日自动热备份（可选）
利用 [deploy/backup-sqlite.sh](./deploy/backup-sqlite.sh) 每天凌晨在线备份 `xp-blog.db` 并保留最近 14 天：

```bash
sudo chmod +x /opt/xp-blog/deploy/backup-sqlite.sh
crontab -e
# 添加以下定时任务（每日 03:30 执行）
30 3 * * * /opt/xp-blog/deploy/backup-sqlite.sh >> /var/log/xp-blog-backup.log 2>&1
```

---

## 📄 开源协议与免责声明

- **源代码**：本项目源代码基于 [MIT License](./LICENSE) 开源，欢迎自由使用、修改与二次开发。
- **第三方复古素材版权说明**：`apps/web/src/assets/` 下收录的 Windows XP 经典壁纸（`bliss.jpg`）、系统图标（`icons/`）、千千静听图标以及瑞星小狮子（卡卡）APNG 动图（`lion/`）**不包含在 MIT 授权范围内**，其版权归各自原著作权人（Microsoft Corporation、瑞星及原软件作者）所有，本仓库仅作个人非商业怀旧展示与前端技术学习交流，禁止用于任何商业用途。
  - 若相关权利人认为本仓库收录的某项素材侵犯了合法权益，请提交 Issue，我将第一时间移除或替换为原创矢量素材。
- **素材归档致谢**：感谢 `ShizukuIchi/winXP`、`B00merang-Artwork/Windows-XP`、`prstephens/xp-wallpapers`、`rwv/Rising-KaKa`、`Sonic853/TTPlayer` 等开源社区归档项目。
- **站内原创内容**：若你在部署后的站点中存放个人博客文章与原创素材，建议在自己的站点另行声明许可（如 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hans) 或保留所有权利），与代码许可相区分。
- **非官方声明**：本项目为致敬经典操作系统交互美学的个人非商业开源作品，与 Microsoft Corporation、瑞星公司等无任何隶属、授权或赞助关系。
