import { useEffect, useId, useState, type ButtonHTMLAttributes, type FormEvent, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';

// 教員側で共通のボタン。見た目は index.css の .btn 系クラスで統一する。
// 既存の className に btn-primary 等が残っていても variant/size として吸収する。
type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'header' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant, size, className = '', type = 'button', ...props }: ButtonProps) {
  const tokens = className.split(/\s+/).filter(Boolean);
  const legacyVariant = (['primary', 'secondary', 'danger', 'header', 'ghost'] as const)
    .find((name) => tokens.includes(`btn-${name}`));
  const legacySize = tokens.includes('btn-sm') ? 'sm' : tokens.includes('btn-lg') ? 'lg' : undefined;
  const rest = tokens.filter((token) => token !== 'btn' && !token.startsWith('btn-') && token !== 'disabled:opacity-50');
  const classes = ['btn', `btn-${variant ?? legacyVariant ?? 'secondary'}`];
  const resolvedSize = size ?? legacySize;
  if (resolvedSize && resolvedSize !== 'md') classes.push(`btn-${resolvedSize}`);
  return <button type={type} className={[...classes, ...rest].join(' ')} {...props} />;
}

// 教員側で共通のドロップダウン。見た目は index.css の .form-select で統一する。
export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const rest = className.split(/\s+/).filter((token) => token && token !== 'form-select');
  return <select className={['form-select', ...rest].join(' ')} {...props} />;
}

// 教員側で共通の入力欄。見た目は index.css の .form-input で統一する
// （ドロップダウン・ボタンと同じピル型の丸角）。
// チェックボックス・ラジオ・非表示ファイルは幅100%にしない。
export function Input({ className = '', type, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const tokens = className.split(/\s+/).filter(Boolean);
  const plain = type === 'checkbox' || type === 'radio' || tokens.includes('hidden');
  const rest = tokens.filter((token) => token !== 'form-input');
  return <input type={type} className={[...(plain ? [] : ['form-input']), ...rest].join(' ')} {...props} />;
}

// 教員側で共通のテキストエリア。見た目は index.css の .form-textarea で統一する。
export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const rest = className.split(/\s+/).filter((token) => token && token !== 'form-textarea');
  return <textarea className={['form-textarea', ...rest].join(' ')} {...props} />;
}

// 共通モーダルの外枠。背景クリック・Escで閉じられる。
// スマホでも収まるよう、幅は画面幅いっぱいまで・余白付きで中央表示する。
function ModalShell({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  // body直下に出して、親要素の重なり順に埋もれないようにする
  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="card w-full max-w-md shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id={titleId} className="card-title mb-3">{title}</h3>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// window.confirm の置き換え（共通確認モーダル）。
// 開くときだけ描画する想定（{open && <ConfirmModal ... />}）。
export function ConfirmModal({ title, message, confirmLabel, cancelLabel = 'キャンセル', danger = false, busy = false, onConfirm, onCancel }: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalShell title={title} onClose={() => { if (!busy) onCancel(); }}>
      <div className="mb-4 whitespace-pre-wrap break-words text-sm">{message}</div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy} autoFocus>
          {cancelLabel}
        </Button>
        <Button
          type="button"
          className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? '処理中…' : confirmLabel}
        </Button>
      </div>
    </ModalShell>
  );
}

// window.prompt の置き換え（名前入力モーダル）。
// 開くときだけ描画する想定で、開くたびに入力欄は空から始まる。
export function PromptModal({ title, label, placeholder, submitLabel = '保存', busy = false, onSubmit, onCancel }: {
  title: string;
  label: string;
  placeholder?: string;
  submitLabel?: string;
  busy?: boolean;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState('');
  const inputId = useId();
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    onSubmit(trimmed);
  };
  return (
    <ModalShell title={title} onClose={() => { if (!busy) onCancel(); }}>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor={inputId}>{label}</label>
          <Input
            id={inputId}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            disabled={busy}
            autoFocus
          />
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
            キャンセル
          </Button>
          <Button type="submit" className="btn btn-primary" disabled={busy || !value.trim()}>
            {busy ? '保存中…' : submitLabel}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
