import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Sheet } from './Sheet';
import { CopyIcon, SparkIcon } from './icons';

export function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    el.remove();
    return ok;
  } catch {
    return false;
  }
}

export function QrSheet({
  open,
  onClose,
  url,
  code = '',
  posterUrl = '',
  onCopied,
}: {
  open: boolean;
  onClose: () => void;
  url: string;
  code?: string;
  posterUrl?: string;
  onCopied: (ok: boolean) => void;
}) {
  const [dataUrl, setDataUrl] = useState('');
  const isRoom = code.length > 0;

  useEffect(() => {
    if (!open) return;
    let alive = true;
    // 中等纠错 + 4 格静区 + 深色模块：模块更少、留白更足，手机从屏幕上拍也更容易识别
    QRCode.toDataURL(url, { margin: 4, width: 720, errorCorrectionLevel: 'M', color: { dark: '#061226', light: '#ffffff' } })
      .then((result) => {
        if (alive) setDataUrl(result);
      })
      .catch(() => {
        if (alive) setDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [open, url]);

  return (
    <Sheet open={open} onClose={onClose} eyebrow={isRoom ? 'SCAN TO JOIN' : 'SHARE THE PARTY'} title={isRoom ? '让 TA 扫一扫加入' : '把圣诞夜分享出去'}>
      <div className="qr-box">
        {dataUrl ? (
          <img src={dataUrl} alt={isRoom ? `加入房间 ${code} 的二维码` : '圣诞雪夜派对体验二维码'} className="qr-img" />
        ) : (
          <div className="qr-loading">二维码生成中…</div>
        )}
        {isRoom ? (
          <p className="qr-room">
            房间码 <strong>{code}</strong>
          </p>
        ) : (
          <p className="qr-room">
            扫码打开 <strong>圣诞雪夜派对</strong>
          </p>
        )}
        <p className="qr-url">{url}</p>
        <p className="form-msg">
          {isRoom
            ? '用另一台手机的相机或微信扫一扫，就能直接进这个房间；扫不出来也没关系，复制链接发给 TA 点开就行。'
            : '手机相机或微信扫一扫，任何人都能打开体验；扫不出来也没关系，直接复制链接粘贴到浏览器就好。'}
        </p>
        <div className="qr-actions">
          <button
            type="button"
            className="btn3d btn3d--block qr-copy"
            onClick={async () => {
              const ok = await copyText(url);
              onCopied(ok);
            }}
          >
            <CopyIcon size={18} /> {isRoom ? '复制房间链接' : '复制体验链接'}
          </button>
          {posterUrl && (
            <a className="btn3d btn3d--ghost btn3d--block qr-poster-link" href={posterUrl} target="_blank" rel="noreferrer">
              <SparkIcon size={17} /> 打开可点击的海报页
            </a>
          )}
        </div>
      </div>
    </Sheet>
  );
}

export function HowToSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} eyebrow="HOW TO PLAY" title="怎么玩">
      <div className="howto">
        <section>
          <h3>
            <span>0</span> 选个身份进来
          </h3>
          <p>专属账号只有 ailee 和 iailee 两个，第一次使用时在本设备设一个 6 位以上的暗号，之后用它登录；换一台手机需要重新设一次。不是这两个账号？在登录页最下面点「先以游客身份体验一下」，游客也能玩全部 14 款游戏和联机房间，只是名字和头像随机生成。</p>
        </section>
        <section>
          <h3>
            <span>1</span> 两个人进同一个房间
          </h3>
          <p>一个人点「创建房间」，把 4 位房间码、链接或二维码发给另一个人；另一个人打开链接、扫码或输入房间码加入。首页最下面的「分享二维码」和房间里的二维码都能打开分享弹层，扫不出来就点「复制链接」发给 TA。两个人不在同一个地方也能一起玩。</p>
        </section>
        <section>
          <h3>
            <span>2</span> 房主选游戏，点开始
          </h3>
          <p>房间里一共有 14 款双人小游戏：实时对战、手速反应、派对问答、你画我猜、棋牌记忆、脑力闯关都有，大部分还带 3 关以上的关卡。房主选好后两个人一起进入游戏，倒数 3、2、1 开局。</p>
        </section>
        <section>
          <h3>
            <span>❄</span> 雪球大作战
          </h3>
          <p>三局两胜！左边摇杆走位（电脑用 WASD / 方向键），右边按钮丢雪球（电脑用空格 / J），雪球会自动瞄准 TA。每局 5 颗爱心，每局障碍物随机刷新；场上会刷新爱心、巨型雪球和护盾（挡下一次伤害）。先赢两局的人获胜。</p>
        </section>
        <section>
          <h3>
            <span>🛷</span> 雪橇冲刺
          </h3>
          <p>3 关连滑：松林雪道 360m → 冰湖疾风 420m → 极光夜 480m，速度越来越快。按左 / 右（或点屏幕两侧、A/D）换道，躲开松树和雪人；吃普通礼物短加速，金色大礼物超长加速，踩到蓝色冰面会打滑减速。三关总用时更短的人赢。</p>
        </section>
        <section>
          <h3>
            <span>🔨</span> 雪地打地鼠
          </h3>
          <p>3 关：热身雪场 8 只 → 黄金雪场 10 只 → 极速雪场 12 只。3D 小驯鹿会从 3×3 雪洞里冒头，看到就点（电脑按 1–9）。第 2 关起混入金色驯鹿（点中 -0.8 秒）和雪人炸弹（千万别敲，敲到 +1 秒，不敲会自己消失）；敲错雪洞 +0.5 秒。击中会实时爆出雪花、冲击波和震动，三关总用时更短的人赢。</p>
        </section>
        <section>
          <h3>
            <span>🎨</span> 你画我猜
          </h3>
          <p>6 轮轮流当小画家，8 大主题 400+ 词库（圣诞 / 美食 / 动物 / 物品 / 动作 / 影视歌曲 / 地点职业 / 自然交通）。每轮抽一个主题，画手从同主题的简单 / 进阶 / 挑战三档里选一个，也可以自己出词（2–12 个字）；12 种颜色 + 撤销 / 清空。猜手打字猜词，每轮有三次逐字提示，猜得越接近会提示「很接近！」，按剩余时间拿 10–20 默契分，局末还有本局画展。</p>
        </section>
        <section>
          <h3>
            <span>💞</span> 心有灵犀
          </h3>
          <p>固定 12 题，128 题大题库随机抽。两个人同时选答案，都选完后一起揭晓：普通题 +1 分，⚡ 闪电题只有 10 秒，💎 双倍题 +2 分，连续 3 题默契还会触发连击奖励 +1。最后按默契分 / 满分看看你们有多懂彼此。</p>
        </section>
        <section>
          <h3>
            <span>🎲</span> 真心话 · 骰子之夜
          </h3>
          <p>只玩真心话、没有大冒险！1150+ 道情侣向问题分 4 档尺度 × 8 大主题（甜蜜 / 吃醋 / 脑洞 / 亲密 / 未来 / 圣诞 / 底线 / 小秘密）。12 轮双方轮流掷骰子随机抽题：1–2 微甜、3–4 心动、5 火辣、6 上头。掷骰者口头回答，答完点「答完啦」，由对方评价：太坦诚 +3 / 勉强过关 +1 / 在敷衍 0 并触发追问（追问过关再 +2）；每人有 2 次跳过机会（-2 心跳，最低 0）。基础心跳 = 骰子点数 + 2，最后比谁的心跳值更高，谁是真心话大王！还能实时丢 😏 😳 ❤️ 🔥 反应表情。</p>
        </section>
        <section>
          <h3>
            <span>🎁</span> 雪夜四子棋
          </h3>
          <p>三局两胜：第 1 局 7×6 连 4，第 2 局 6×6 连 4，决胜局 7×7 连 5。红绿礼盒轮流落进雪柜，点一列就能落子（电脑按 1–7），横、竖、斜先连成目标数量的一方赢下该局；先赢两局的人拿下比赛。</p>
        </section>
        <section>
          <h3>
            <span>🃏</span> 圣诞翻翻乐
          </h3>
          <p>3 关：4×4（8 对）→ 4×5（10 对）→ 4×6（12 对），48 组圣诞图案每关随机抽。轮流翻开两张找一样的图案，配对成功 +1 分还能继续翻，配错换对方；三关总配对数多的人赢。</p>
        </section>
        <section>
          <h3>
            <span>⚡</span> 极光反应
          </h3>
          <p>5 回合反应对决。每回合极光会随机等 1.3–4 秒后突然变绿，变绿的一瞬间立刻点下去，反应更快的人赢下这一回合；提前点算抢跑直接判负，5 回合后抢下更多回合的人获胜。</p>
        </section>
        <section>
          <h3>
            <span>🎯</span> 极地弹射
          </h3>
          <p>3 关：初雪靶场 → 移动雪靶 → 极地侧风。在画面上按住向后拉弓、松手发射雪球，每关 3 发；靶心 10 环、内圈 8 环、中圈 5 环、外圈 3 环、擦边 1 环。第 2 关靶子会左右移动，第 3 关还会刮起变化的侧风，三关总环数高的人赢。</p>
        </section>
        <section>
          <h3>
            <span>🏮</span> 雪夜灯谜
          </h3>
          <p>3 关 × 每关 5 题：emoji 看图猜词 → 谐音与脑筋急转弯 → 字谜。4 选 1 抢答，一次答对 +10 分，答错会加时 1.5 秒但还能继续选（+6 分），三关总分高的人赢。</p>
        </section>
        <section>
          <h3>
            <span>🌀</span> 雪夜迷宫
          </h3>
          <p>6 关随机迷宫，从 5×5 一路变大到 10×10。用方向键 / WASD / 滑动 / 方向按钮走到 🎁 出口过关，路上收集 ❄ 每朵 +10 分；每关用时越短、雪花越多越好，6 关总分高的人赢。</p>
        </section>
        <section>
          <h3>
            <span>🔮</span> 雪花记忆
          </h3>
          <p>5 关矩阵记忆：3×3 → 3×3 → 4×4 → 4×4 → 5×5，亮起的雪花从 3 朵增加到 7 朵。先看几秒记住位置，熄灭后凭记忆全部点出来；点错会加时 1.5 秒，每关按错误次数拿分，5 关总分高的人赢。</p>
        </section>
        <section>
          <h3>
            <span>🧮</span> 雪球速算
          </h3>
          <p>3 关速算：加减法热身 → 乘除法挑战 → 混合运算决战，每关 4 道 4 选 1。一次答对 +10 分，答错加时 2 秒但还能继续选（+5 分），三关总分高的人赢。</p>
        </section>
        <section>
          <h3>
            <span>🎵</span> 音乐盒与背景音乐
          </h3>
          <p>默认播放内置的公版圣诞颂歌（Jingle Bells、Silent Night、We Wish You a Merry Christmas 和原创雪夜铃铛），全部用八音盒音色实时合成。想听 Last Christmas、周杰伦《爱情废柴》、陈奕迅《圣诞结》等版权歌曲，点首页最下面的「音乐盒」→「导入本地音乐」，选择你自己设备上的音频文件即可；歌曲只保存在本机浏览器里，不会上传，清除浏览器数据后需要重新导入。</p>
        </section>
        <section>
          <h3>
            <span>💡</span> 小提示
          </h3>
          <p>建议用手机自带浏览器（Safari / Chrome）打开，声音更完整。每款游戏每局都会用新的随机种子：雪球障碍、雪橇关卡、题库抽题、翻翻乐图案、打地鼠顺序、迷宫和记忆矩阵都会变化。暗号只保存在当前设备上，忘记暗号可以清空后重设；两个人的网络都会自动选择最快的通道，掉线后回到房间会自动重连。</p>
        </section>
      </div>
    </Sheet>
  );
}
