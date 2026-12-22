import { useEffect, type ReactNode } from 'react';
import { CloseIcon } from './icons';

export function Sheet({
  open,
  onClose,
  title,
  eyebrow,
  children,
  className = '',
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  className?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="sheet-root" role="dialog" aria-modal="true" aria-label={title || eyebrow || '弹窗'}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className={`sheet glass ${className}`}>
        <div className="sheet__grab" aria-hidden="true" />
        {(title || eyebrow) && (
          <div className="sheet__head">
            <div>
              {eyebrow && <span className="sheet__eyebrow">{eyebrow}</span>}
              {title && <h2 className="sheet__title">{title}</h2>}
            </div>
            <button type="button" className="icon-btn sheet__close" onClick={onClose} aria-label="关闭">
              <CloseIcon size={18} />
            </button>
          </div>
        )}
        <div className="sheet__body">{children}</div>
      </div>
    </div>
  );
}

export function Toast({ text, id }: { text: string; id: number }) {
  return (
    <div className="toast" role="status" aria-live="polite" key={id}>
      <span className="toast__dot" aria-hidden="true" />
      {text}
    </div>
  );
}
