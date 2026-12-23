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
          <p>专属账号只有 ailee 和 iailee 两个，第一次使用时在本设备设一个 6 位以上的暗号，之后用它登录；换一台手机需要重新设一次。不是这两个账号？在登录页最下面点「先以游客身份体验一下」，游客也能玩全部 8 款游戏和联机房间，只是名字和头像随机生成。</p>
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
          <p>房间里一共有 8 款双人小游戏：实时对战、手速比拼、默契问答、你画我猜、轮流棋牌都有。房主选好后两个人一起进入游戏，倒数 3、2、1 开局。</p>
        </section>
        <section>
          <h3>
            <span>❄</span> 雪球大作战
          </h3>
          <p>左边摇杆走位（电脑用 WASD / 方向键），右边按钮丢雪球（电脑用空格 / J），雪球会自动瞄准 TA。每人 5 颗爱心，先打光对方爱心的人赢。场地上会刷新爱心和巨型雪球。</p>
        </section>
        <section>
          <h3>
            <span>🛷</span> 雪橇冲刺
          </h3>
          <p>雪橇自动往前冲，按左 / 右（或点屏幕两侧、A/D）换道。躲开松树和雪人，顺路吃礼物，先冲过终点线的人赢。撞到障碍会减速一小会儿。</p>
        </section>
        <section>
          <h3>
            <span>🔨</span> 雪地打地鼠
          </h3>
          <p>3×3 的雪洞里会依次冒出 10–15 只小驯鹿（每局数量、位置和顺序都随机），看到哪只就点哪个雪洞（电脑可按 1–9）。敲完所有小驯鹿用时更短的人赢，敲错洞会罚 0.5 秒，两边进度实时可见。</p>
        </section>
        <section>
          <h3>
            <span>🎨</span> 你画我猜
          </h3>
          <p>一共 4 轮，轮流当小画家。画手从 3 个随机词（简单 / 进阶 / 挑战各一个）里挑一个画出来（不能写字哦），词池里有一百多个词，每局抽到的都不一样；猜的人打字猜词，猜中或时间到一起揭晓。画手和猜手都有各自的界面，猜错的话会变成小气泡飘在画板上。</p>
        </section>
        <section>
          <h3>
            <span>💞</span> 心有灵犀
          </h3>
          <p>从大题库里随机抽 8–12 道关于喜好和圣诞的小问题，每局题量、题目和选项顺序都不一样；两个人同时选答案，都选完后一起揭晓——选得一样就加 1 分默契值，最后按比例看看你们有多默契。</p>
        </section>
        <section>
          <h3>
            <span>💬</span> 你问我答
          </h3>
          <p>从大题库里随机抽 8–12 道题轮流来，每局题目和选项顺序都不同：轮到谁，谁就认真回答关于自己的问题；另一个人来猜「TA 会选哪个」。两个人都答完一起揭晓，猜中 +1，最后看谁更懂谁。</p>
        </section>
        <section>
          <h3>
            <span>🎁</span> 雪夜四子棋
          </h3>
          <p>红绿礼盒轮流落进 7 列雪柜，横、竖、斜先连成 4 个同色礼盒的一方获胜。点一列就能落子（电脑可按 1–7），棋盘下满没人连成 4 个就是平局。</p>
        </section>
        <section>
          <h3>
            <span>🃏</span> 圣诞翻翻乐
          </h3>
          <p>每局从 31 组圣诞图案里随机抽 8 对（16 张卡牌）扣在桌上，轮流翻开两张找一样的图案，每局图案和位置都不一样。配对成功就 +1 分并且还能接着翻；配错了就扣回去换对方，最后配对更多的人赢。</p>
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
          <p>建议用手机自带浏览器（Safari / Chrome）打开，声音更完整。每款游戏每局都会用新的随机种子：雪球掉落、雪橇障碍、题库抽题、翻翻乐图案、打地鼠数量都会变化。暗号只保存在当前设备上，忘记暗号可以清空后重设；两个人的网络都会自动选择最快的通道，掉线后回到房间会自动重连。</p>
        </section>
      </div>
    </Sheet>
  );
}
