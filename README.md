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
| 🔨 雪地打地鼠 | 3×3 雪洞依次冒出 12 只小驯鹿，看到就点（电脑可 1–9），用时短的人赢；敲错罚 0.5 秒。 | 约 30 秒 |
| 🎨 你画我猜 | 4 轮轮流当画手，从 3 个词里选一个画（不能写字），对方打字猜词，猜中或时间到揭晓。 | 约 3 分钟 |
| 💞 心有灵犀 | 10 道 4 选 1 默契题，同时作答、同时揭晓，选得一样 +1 分默契值。 | 约 2 分钟 |
| 💬 你问我答 | 10 道题轮流回答关于自己的问题，对方猜「TA 会选哪个」，两人都答完一起揭晓，猜中 +1。 | 约 2–3 分钟 |
| 🎁 雪夜四子棋 | 红绿礼盒轮流落进 7 列雪柜，横 / 竖 / 斜先连成 4 个同色礼盒的一方获胜，下满为平局。 | 约 2 分钟 |
| 🃏 圣诞翻翻乐 | 4×4 共 16 张卡牌，轮流翻两张找相同图案；配对 +1 并继续翻，配错翻回换人，配对多者赢。 | 约 1–2 分钟 |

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
  - `雪夜派对海报.png`（1080×1920，含两位猫头像、超大二维码、8 款游戏标签、网址与提示）
  - `雪夜派对二维码-纯码.png`（1000×1000 纯二维码）
- 网页资源：`public/share-poster.png`（与海报同步）、`public/poster.html`（公开海报页，展示海报、可点击的体验按钮、复制链接、保存海报）。
- 重新生成（默认 `QR_URL=https://leejiayi1025.github.io/christmas-snow-party/`）：

  ```bash
  node .qa/qr.mjs            # 生成海报 + 纯二维码，并同步 public/share-poster.png
  QR_URL=https://你的地址/ node .qa/qr.mjs
  ```

- 二维码使用纠错等级 M、4 格静区、深色模块 `#061226`、720/1000px 输出，比之前的 H 级大留白版更容易被手机相机识别；应用内和海报上的二维码均已用 `pyzbar` 解码验证，包括缩到 390px 再 JPEG 压缩后仍可解出。
- 游戏内二维码内容：游客首页为 `<origin><path>?trial=1`，专属账号首页为 `<origin><path>`，房间内为 `<origin><path>?room=<4位房间码>`。

## 技术说明

- **前端**：React 19 + Vite 7 + TypeScript + three.js（@react-three/fiber / drei），PWA 可添加到主屏幕；全部音效和八音盒 BGM 用 Web Audio 实时合成，没有音频文件。
- **联机**：纯静态页面，没有自建服务器。
  - 信令与保底中继：公共 MQTT over WSS（主 `broker.emqx.io:8084`，备 `test.mosquitto.org:8081`），房间 topic 为 `xmas-snow-party/v1/<房间码>`，只传昵称、头像标识和游戏状态，没有账号和隐私数据。
  - 进房后两端会尝试用 WebRTC DataChannel 直连（STUN 打洞），成功后面板显示「直连 · 超快」；打洞失败或断开时自动回落到 MQTT 中继，并把同一条消息两路并发、按消息 id 去重。
- **房间码**：4 位，字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（去掉 0/O、1/I/L 等易混字符）。
- **认证**：`src/lib/auth.ts`。账号白名单只有 `ailee`、`iailee`；密码用 PBKDF2-SHA256 150000 轮（WebCrypto 不可用时退回纯 JS SHA-256 2500 轮）+ 16 字节随机盐，存在本设备 `localStorage`（key `christmas-snow-party-auth-v1`）。会话同样在 `localStorage`。游客在 `sessionStorage`（key `christmas-snow-party-guest-v1`）。
- **性能**：手机端自动降低 DPR、阴影贴图分辨率与粒子数量；主要游戏对象池化。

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
  ui/                     登录页、首页、房间、账号弹层、二维码 / 玩法弹层、头像、图标
  lib/                    音频合成、彩带、随机数、本地档案与游客、认证
  data/                   游戏说明、账号、题库、你画我猜词库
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
| `QA_GAME=whack node .qa/deep8.mjs` | 指定游戏完整一局 + 结算 + 再来一局 + 退出确认 + 房主离开（支持 whack / draw / quiz / knowme / connect / memory；`quiz` 走旧版 10 题回归路径） |
| `node .qa/smoke8.mjs` | 登录两位账号进房后，依次进入 5 款新游戏（倒计时 / 基础玩法 / 退出确认回房间）；`QA_ONLY=snowball,sled,quiz node .qa/smoke8.mjs` 可冒烟旧 3 款 |
| `QA_URL=https://leejiayi1025.github.io/christmas-snow-party/ node .qa/share.mjs` | 线上版本海报页与游客 / 二维码流程 |

旧脚本 `.qa/flow.mjs`、`.qa/deep.mjs` 是最初 3 款游戏、未加登录门禁时的版本，已不再维护。

## 说明与局限

- 登录/注册是**纯前端本地门禁**：账号白名单和密码校验都在浏览器里完成，只存在当前设备的 `localStorage`，作用是氛围和防止误入，不能当作真正的安全认证；换一台设备 / 换浏览器需要重新给账号设暗号。
- 「忘记暗号」只能清空本设备上该账号的暗号后重新设置。
- 联机依赖公共 MQTT 中继与 WebRTC，公共 broker 不保证 SLA；只传昵称、头像标识和游戏状态，不要在里面输入敏感信息。
- 游客链接（`?trial=1`）和海报页是公开可访问的，任何人都能体验 8 款游戏；专属账号的猫头像和名字只在登录后显示。
- GitHub Pages 在国内网络环境下可能加载较慢，需要网络能访问 `github.io`。
