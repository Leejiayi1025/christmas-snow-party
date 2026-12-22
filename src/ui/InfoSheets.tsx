import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Sheet } from './Sheet';
import { CopyIcon } from './icons';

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

export function QrSheet({ open, onClose, url, code, onCopied }: { open: boolean; onClose: () => void; url: string; code: string; onCopied: (ok: boolean) => void }) {
  const [dataUrl, setDataUrl] = useState('');
  useEffect(() => {
    if (!open) return;
    let alive = true;
    QRCode.toDataURL(url, { margin: 1, width: 520, errorCorrectionLevel: 'M', color: { dark: '#081428', light: '#ffffff' } })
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
    <Sheet open={open} onClose={onClose} eyebrow="SCAN TO JOIN" title="让 TA 扫一扫加入">
      <div className="qr-box">
        {dataUrl ? <img src={dataUrl} alt={`加入房间 ${code} 的二维码`} className="qr-img" /> : <div className="qr-loading">二维码生成中…</div>}
        <p className="qr-room">
          房间码 <strong>{code}</strong>
        </p>
        <p className="form-msg">用手机相机或微信扫一扫，就能直接打开这个房间。</p>
        <button
          type="button"
          className="btn3d btn3d--ghost btn3d--block"
          onClick={async () => {
            const ok = await copyText(url);
            onCopied(ok);
          }}
        >
          <CopyIcon size={18} /> 复制房间链接
        </button>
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
            <span>1</span> 两个人进同一个房间
          </h3>
          <p>一个人点「创建房间」，把 4 位房间码或链接发给另一个人；另一个人打开链接或输入房间码加入。两个人不在同一个地方也能一起玩。</p>
        </section>
        <section>
          <h3>
            <span>2</span> 房主选游戏，点开始
          </h3>
          <p>房间里一共有 3 个双人小游戏，房主选好后两个人都进入游戏，倒数 3、2、1 一起开局。</p>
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
            <span>💞</span> 心有灵犀
          </h3>
          <p>10 道关于喜好和圣诞的小问题，两个人同时选答案；都选完后一起揭晓——选得一样就加 1 分默契值，最后看看你们有多默契。</p>
        </section>
        <section>
          <h3>
            <span>💡</span> 小提示
          </h3>
          <p>建议用手机自带浏览器（Safari / Chrome）打开，声音更完整；两个人的网络都会自动选择最快的通道，掉线后回到房间会自动重连。</p>
        </section>
      </div>
    </Sheet>
  );
}
