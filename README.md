# 圣诞雪夜派对 · SNOWY CHRISTMAS PARTY

两个人的圣诞联机小游戏：打开链接、输入房间码（或扫码），就能和 TA 各自用手机一起玩。
真 3D 低多边形卡通雪夜场景，8 款双人小游戏，从「互相砸雪球」到「一起猜心思」，全部在一个房间里换着玩。

- 线上地址：<https://leejiayi1025.github.io/christmas-snow-party/>
- 可点击海报页（任何人可体验）：<https://leejiayi1025.github.io/christmas-snow-party/poster.html>
- 游客体验直达：<https://leejiayi1025.github.io/christmas-snow-party/?trial=1>

## 8 款小游戏

| 游戏 | 玩法 | 一局时长 |
| --- | --- | --- |
| ❄ 雪球大作战 | 实时 1v1。左下摇杆走位（电脑 WASD / 方向键），右下按钮丢雪球（空格 / J），自动瞄准 TA。每人 5 颗爱心，先打光对方爱心赢；命中会击退 TA。场地随机刷新「爱心」和「巨型雪球」。 | 约 1 分钟 |
| 🛷 雪橇冲刺 | 实时 1v1 竞速。雪橇自动前进，点屏幕左 / 右或 A / D 换道，躲开松树、雪人，吃礼物短暂加速，先过终点赢。 | 约 30 秒 |
| 🔨 雪地打地鼠 | 3×3 雪洞依次冒出 **10–15 只**小驯鹿（每局数量、出现位置和顺序随机），看到就点（电脑可 1–9），用时短的人赢；敲错罚 0.5 秒。 | 约 30 秒 |
| 🎨 你画我猜 | 4 轮轮流当画手，每轮从 3 个随机词（简单 / 进阶 / 挑战各一）里选一个画（不能写字），对方打字猜词，猜中或时间到揭晓；词池共 183 个词。 | 约 3 分钟 |
| 💞 心有灵犀 | 从 88 道大题库里随机抽 **8–12 道** 4 选 1 默契题（题目与选项顺序都打乱），同时作答、同时揭晓，选得一样 +1 分默契值。 | 约 2 分钟 |
| 💬 你问我答 | 从 90 道大题库里随机抽 **8–12 道**题轮流回答关于自己的问题，对方猜「TA 会选哪个」，两人都答完一起揭晓，猜中 +1。 | 约 2–3 分钟 |
| 🎁 雪夜四子棋 | 红绿礼盒轮流落进 7 列雪柜，横 / 竖 / 斜先连成 4 个同色礼盒的一方获胜，下满为平局。 | 约 2 分钟 |
| 🃏 圣诞翻翻乐 | 每局从 **31 组**圣诞图案里随机抽 **8 对**（4×4 共 16 张牌），轮流翻两张找相同图案；配对 +1 并继续翻，配错翻回换人，配对多者赢。 | 约 1–2 分钟 |

### 每局都不一样

- 房主每次点「开始 / 再来一局」都会生成全新的随机种子，两个人用同一颗种子，所以看到的是同一套题 / 同一张地图，但下一局就换了。
- 雪球大作战：爱心 / 巨型雪球掉落点与类型随机；雪橇冲刺：每局重新生成整条 3 车道障碍与礼物；心有灵犀 88 题抽 8–12、你问我答 90 题抽 8–12（选项顺序也洗牌）；你画我猜 60 简单 + 60 进阶 + 63 挑战词池每轮随机不重复；翻翻乐 31 选 8；打地鼠 10–15 只随机序列；四子棋由双方落子决定。

## 账号与游客

- **专属账号 `ailee` / `iailee`**：固定名字和猫咪照片头像（`public/avatars/ailee.jpg` 白色长毛小猫、`public/avatars/iailee.jpg` 狸白小猫）。在登录页选账号，首次使用要设 6–48 位暗号（两次确认），之后再登录；支持退出登录和忘记暗号重置。
- **游客体验**：登录页底部点「不是 ailee 或 iailee？先以游客身份体验一下」，或在海报页点「立即体验」/ 打开 `?trial=1`，会自动以随机名字 + emoji 头像的游客身份进入，8 款游戏和联机房间都能玩。游客身份放在 `sessionStorage`，关掉页面就消失；随时可在「我的账号」里退出体验去登录专属账号。
- 登录/注册完全是前端本地门禁（见下方「说明与局限」）。

## 怎么玩

1. 一个人点「创建房间」，把 4 位房间码、房间链接或二维码发给 TA。
2. 另一个人打开链接（自动进房）或输入房间码加入；用房间二维码扫码进来的游客也会自动加入。
3. 房主选一个小游戏，点「开始」，两边一起 3、2、1 倒计时开局。
4. 结算页可以「再来一局」，也可以返回房间换游戏。
5. 首页底部「分享二维码」可打开分享弹层；房间顶部也能打开「让 TA 扫一扫加入」的房间二维码弹层。弹层里都有链接文本、「复制链接」按钮和「打开可点击的海报页」。

## 海报与二维码

- 项目根目录：
  - `雪夜派对海报.png`（1080×1920，**不含任何姓名 / 猫头像 / 暗号等隐私信息**；超大二维码、8 款游戏标签、网址与「直接游客体验」提示）
  - `雪夜派对二维码-纯码.png`（1000×1000 纯二维码）
- 网页资源：`public/share-poster.png`（与海报同步）、`public/poster.html`（公开海报页：展示海报、一个直接进入游客体验的按钮、复制体验链接、保存海报；文案均为通用说明，不出现专属账号名、猫咪头像或暗号提示）。
- 重新生成（默认 `QR_URL=https://leejiayi1025.github.io/christmas-snow-party/?trial=1`，脚本内已移除头像与昵称渲染）：

  ```bash
  node .qa/qr.mjs            # 生成海报 + 纯二维码，并同步 public/share-poster.png
  QR_URL=https://你的地址/ node .qa/qr.mjs
  ```

- 二维码使用纠错等级 M、4 格静区、深色模块 `#061226`、720/1000px 输出；应用内、海报 PNG 与纯码均已用 `pyzbar` 解码验证，海报与纯码均解出 `https://leejiayi1025.github.io/christmas-snow-party/?trial=1`。
- 二维码内容：**首页分享二维码（含已登录账号）与海报二维码统一为 `?trial=1` 游客直达链接**；房间内二维码为 `<origin><path>?room=<4位房间码>`。

## 背景音乐 · 音乐盒

首页底部点「音乐盒」打开：

- **内置圣诞颂歌（公版，实时合成）**：Jingle Bells（铃儿响叮当）、Silent Night（平安夜）、We Wish You a Merry Christmas（祝你圣诞快乐）以及原创《Snowy Sleigh Bells 雪夜铃铛》，全部用 Web Audio 八音盒 / 雪橇铃音色实时合成，不打包任何音频文件。默认播放 Jingle Bells，切换后记住选择（`localStorage` key `christmas-snow-party-music-v1`）。
- **我的音乐（本机导入）**：点「导入本地音乐」选择本机 mp3 / m4a / aac / wav / ogg / opus / flac 等文件（单首 ≤ 15MB），文件以 Blob 存进 IndexedDB（库名 `christmas-snow-party-music`），只在当前设备的浏览器里播放，**不会上传**；可多首管理、点击切换、删除，刷新后恢复上次播放的曲目。
- **版权说明**：像 Last Christmas、周杰伦《爱情废柴》、陈奕迅《圣诞结》这类版权歌曲**没有**内置或打包（避免侵权），请自行把已拥有的音频文件导入本机音乐盒播放。
- 音乐与游戏音效共用右上角声音开关：关闭声音时全部静音，打开后继续播放；首次进入需要一次点击 / 触摸手势才能出声（浏览器自动播放策略）；页面刷新后恢复了上次选曲，但仍在首次手势后开始播放。
- 实现：`src/lib/audio.ts`（合成器 + 外部 `HTMLAudioElement` + 统一静音 / 切换调度）、`src/lib/musicLibrary.ts`（IndexedDB 与偏好持久化）、`src/ui/MusicSheet.tsx` + `src/styles/music.css`。

## 技术说明

- **前端**：React 19 + Vite 7 + TypeScript + three.js（@react-three/fiber / drei），PWA 可添加到主屏幕；游戏音效与内置圣诞颂歌（公版）用 Web Audio 实时合成，用户导入的本地音乐用 `HTMLAudioElement` 循环播放并保存在 IndexedDB。
- **联机**：纯静态页面，没有自建服务器。
  - 信令与保底中继：公共 MQTT over WSS，**同时并行连接 4 个公共 broker**（`broker.emqx.io:8084`、`mqtt-dashboard.com:8884`、`test.mosquitto.org:8081`、`broker.hivemq.com:8884`），首个连上即可开始，其余在后台继续连接 / 自动重连；每条消息发到所有已连上的 broker，接收端按消息 id 去重。公共 broker 时快时慢，这样做只要两台设备有任意一个共同连上的 broker 就能互通，不会因为先后回退到不同 broker 而互相找不到。房间 topic 为 `xmas-snow-party/v1/<房间码>`，只传昵称、头像标识和游戏状态，没有账号和隐私数据。
  - 扫码 / 邀请链接进房：`?room=<房间码>` 未登录时，登录页顶部会显示「TA 正在房间里等你！」邀请横幅，底部按钮变成金色的「以游客身份直接加入房间」；无论是登录专属账号还是点游客，都会自动弹出加入弹层并进房。
  - 进房后两端会尝试用 WebRTC DataChannel 直连（STUN 打洞），成功后面板显示「直连 · 超快」；打洞失败或断开时自动回落到 MQTT 中继，并把同一条消息两路并发、按消息 id 去重。
- **房间码**：4 位，字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（去掉 0/O、1/I/L 等易混字符）。
- **认证**：`src/lib/auth.ts`。账号白名单只有 `ailee`、`iailee`；密码用 PBKDF2-SHA256 150000 轮（WebCrypto 不可用时退回纯 JS SHA-256 2500 轮）+ 16 字节随机盐，存在本设备 `localStorage`（key `christmas-snow-party-auth-v1`）。会话同样在 `localStorage`。游客在 `sessionStorage`（key `christmas-snow-party-guest-v1`）。
- **性能**：手机端自动降低 DPR、阴影贴图分辨率与粒子数量；主要游戏对象池化。
- **首屏加载与更新**：
  - 首屏（登录 / 首页）只加载核心代码（约 119KB gzip）；3D 大厅和 8 款游戏、mqtt、二维码 / 音乐盒弹层都拆成按需加载的独立 chunk，首屏渲染后空闲时再后台预下载 3D / 游戏 chunk。
  - `index.html` 内置即时显示的雪花加载动画，脚本加载失败 / 运行出错 / 超过 12 秒还没好时会直接显示中文原因和「刷新重试」按钮，不用等 JS 下载完才看到东西。
  - Service Worker 只预缓存图标和 manifest（约 250KB），**不缓存 HTML / JS / CSS**，每次打开直接走网络拿最新版本，旧版缓存不会把手机卡在旧代码上；新版 SW 接管后会自动刷新一次。
- **老设备兼容**：
  - 通过 `@vitejs/plugin-legacy` 同时产出两套代码：现代浏览器（Chrome 80+ / Safari 13+）走 `type="module"` + 少量 API polyfill；老一些的 iPhone（iOS 12+ Safari）和安卓 / 微信内置浏览器自动走 `nomodule` + SystemJS 的 legacy 包，不会因为新语法直接白屏。
  - 启动时探测 WebGL2：不支持 WebGL2（或 3D 场景创建失败）的设备不会整页崩溃，登录 / 首页 / 房间照常用 CSS 雪夜背景；进入游戏时显示中文提示和「返回房间」按钮，而不是白屏（`src/ui/SceneBoundary.tsx`）。

## 本地开发

```bash
npm install
npm run dev         # http://localhost:5174
npm run build       # 类型检查 + 构建到 dist/（根路径）
npm run build:pages # 构建 GitHub Pages 版本到 dist-pages/（/christmas-snow-party/ 前缀）
npm run start       # 构建好的 dist/ 用本地静态服务器打开（端口 1226）
npm run deploy      # 构建并推送到 GitHub Pages（gh-pages 分支）
```

Windows 下可以直接双击 `启动本地预览.cmd` 和 `更新线上游戏.cmd`。

## 目录

```
src/
  App.tsx                 应用状态机：登录门禁 / 首页 / 房间 / 游戏 / 游客
  net/room.ts             房间联机层（MQTT 中继 + WebRTC 直连升级 + 心跳）
  three/                  3D 基础：夜空、雪、松树、礼盒、雪人、木屋、角色 Mascot、大厅雪岛
  games/snowball/         雪球大作战（engine 逻辑 + 3D 场景 + HUD）
  games/sled/             雪橇冲刺（确定性雪道生成 + 3D 赛道 + HUD）
  games/whack/            雪地打地鼠
  games/draw/             你画我猜
  games/quiz/             心有灵犀 / 你问我答（共用 quiz 引擎，两套数据与模式）
  games/connect/          雪夜四子棋
  games/memory/           圣诞翻翻乐
  ui/                     登录页、首页、房间、账号弹层、二维码 / 玩法 / 音乐盒弹层、头像、图标
  lib/                    音频合成与外部音乐调度、本机音乐库、彩带、随机数、本地档案与游客、认证
  data/                   游戏说明、账号、随机大题库（心有灵犀 88 / 你问我答 90）、你画我猜词库（183）
  styles/                 全局 / 登录 / 首页房间 / 各游戏 HUD 样式
public/
  poster.html             公开可点击海报页
  share-poster.png        分享海报
  avatars/                ailee / iailee 猫咪头像
scripts/                  图标生成、字体清理、部署脚本
.qa/                      QA 脚本（被 .gitignore 忽略，仅本地使用）
```

## QA 脚本（`.qa/`，本地使用）

先启动 `npx vite --port 5174 --strictPort`，再运行（测试用本机 Chrome + SwiftShader；`.qa/*.log` 为输出，`.qa/*.png` 为截图）：

| 脚本 | 覆盖 |
| --- | --- |
| `node .qa/qr.mjs` | 生成海报 + 纯二维码并同步到 `public/` |
| `node .qa/auth.mjs` | 首次注册（空密码 / 太短 / 不一致 / 成功）、错误暗号、退出、双账号、刷新保持、忘记暗号重置、头像 512 加载 |
| `node .qa/share.mjs` | 海报页图片与复制链接、`?trial=1` 自动游客、游客账号弹层、登录页游客入口、游客刷新保持、首页二维码、房间二维码、离开房间；输出 `qr-home.png` / `qr-room.png` 供解码验证 |
| `node .qa/music.mjs` | 音乐盒：4 首内置颂歌、切换与刷新保持、本地 wav 导入（IndexedDB）、刷新恢复、删除回退、非法文件提示、0 console error |
| `QA_GAME=whack node .qa/deep8.mjs` | 指定游戏完整一局 + 结算 + 再来一局 + 退出确认 + 房主离开（支持 whack / draw / quiz / knowme / connect / memory；quiz / knowme 题量按界面动态读取，whack 目标数按 10–15 动态循环） |
| `node .qa/qrjoin.mjs` | 模拟扫码进房：房主建房后，一台全新手机打开 `?room=房间码`，验证登录页邀请横幅、点游客后自动加入、房主看到客人 |
| `QA_URL=http://localhost:4175/christmas-snow-party/ node .qa/preview3.mjs` | 生产构建（先 `build:pages` 再 `vite preview --outDir dist-pages --base=/christmas-snow-party/ --port 4175`）：正常手机与禁用 WebGL2 的手机都能看到登录页并进首页，legacy / polyfill 资源可访问，0 请求失败 |
| `node .qa/smoke8.mjs` | 登录两位账号进房后，依次进入 5 款新游戏（倒计时 / 基础玩法 / 退出确认回房间）；`QA_ONLY=snowball,sled,quiz node .qa/smoke8.mjs` 可冒烟旧 3 款 |
| `QA_URL=https://leejiayi1025.github.io/christmas-snow-party/ node .qa/share.mjs` | 线上版本海报页与游客 / 二维码流程 |

旧脚本 `.qa/flow.mjs`、`.qa/deep.mjs` 是最初 3 款游戏、未加登录门禁时的版本，已不再维护。

## 说明与局限

- 登录/注册是**纯前端本地门禁**：账号白名单和密码校验都在浏览器里完成，只存在当前设备的 `localStorage`，作用是氛围和防止误入，不能当作真正的安全认证；换一台设备 / 换浏览器需要重新给账号设暗号。
- 「忘记暗号」只能清空本设备上该账号的暗号后重新设置。
- 联机依赖公共 MQTT 中继与 WebRTC，公共 broker 不保证 SLA（现在会同时连 4 个公共 broker 互为备份，但网络受限时仍可能全部连不上）；只传昵称、头像标识和游戏状态，不要在里面输入敏感信息。
- 游客链接（`?trial=1`）和海报页是公开可访问的，任何人都能体验 8 款游戏；专属账号的猫头像和名字只在登录后显示。
- GitHub Pages 在国内网络环境下可能加载较慢，需要网络能访问 `github.io`。如果手机打不开或卡在加载动画：先刷新 / 换 Wi-Fi 或流量重试；在微信里打开时若一直卡住，点右上角 `···` →「在浏览器打开」；进房间失败时加入弹层会给出重试和换网络提示。点「刷新重试」后如果立即又停在加载画面并显示「脚本加载失败」，基本就是当前网络访问 `github.io` 失败，需要换网络或换一个访问域名。
- 如果手机曾经打开过旧版本：新版 Service Worker 接管后会自动刷新一次；若仍停留在旧页面，手动刷新一下即可。
- 老浏览器 / 不支持 WebGL2 的设备：登录、首页、房间和 2D 小游戏可正常使用；3D 小游戏会提示「当前设备不支持 3D 游戏画面」，换 Safari / Chrome 即可。
