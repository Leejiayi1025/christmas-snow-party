import { useEffect, useRef } from 'react';
import { Sheet } from './Sheet';
import { PlayIcon } from './icons';

export type JoinStatus = 'idle' | 'joining' | 'notfound' | 'error';

interface JoinSheetProps {
  open: boolean;
  code: string;
  status: JoinStatus;
  error: string;
  onCodeChange: (code: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function JoinSheet({ open, code, status, error, onCodeChange, onSubmit, onClose }: JoinSheetProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 260);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const joining = status === 'joining';
  const ready = code.length === 4 && !joining;

  return (
    <Sheet open={open} onClose={onClose} eyebrow="JOIN A ROOM" title="输入房间码，加入 TA 的房间">
      <form
        className="join-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onSubmit();
        }}
      >
        <label className="join-code" htmlFor="join-code-input">
          <span className="sr-only">四位房间码</span>
          <input
            id="join-code-input"
            ref={inputRef}
            className="join-code__input"
            value={code}
            onChange={(event) => onCodeChange(event.target.value)}
            placeholder="ABCD"
            maxLength={4}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            disabled={joining}
          />
          <span className="join-code__cells" aria-hidden="true" hidden>
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className={code[i] ? 'is-filled' : ''}>
                {code[i] || ''}
              </i>
            ))}
          </span>
        </label>

        {status === 'notfound' && (
          <p className="form-msg form-msg--error">
            没有找到这个房间：确认 TA 还停在房间里、房间码没输错（不区分大小写），再点一次加入；也可以让 TA 重新创建房间。
          </p>
        )}
        {status === 'error' && (
          <p className="form-msg form-msg--error">
            {error || '联机服务器暂时连不上，请检查网络后再试一次。'}
            <br />
            如果是在微信里打开，可以点右上角 ··· 选择「在浏览器打开」；也可以切换 Wi-Fi / 流量后再试。
          </p>
        )}
        {status === 'idle' && <p className="form-msg">房间码是 4 位字母和数字，不区分大小写，没有 0、1、O、I、L。</p>}

        <button type="submit" className="btn3d btn3d--lg btn3d--block" disabled={!ready}>
          {joining ? (
            <>
              <span className="spinner" aria-hidden="true" /> 正在寻找房间…
            </>
          ) : (
            <>
              <PlayIcon size={20} /> 加入房间
            </>
          )}
        </button>
      </form>
    </Sheet>
  );
}
