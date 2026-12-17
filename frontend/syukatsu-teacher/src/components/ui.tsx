import { Children, isValidElement, useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type ChangeEvent, type FormEvent, type InputHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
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

// 教員側で共通のドロップダウン。
// ブラウザ標準の <select> は開いたリストの角を丸くできないため、
// ボタン＋丸角リストの自作ドロップダウンに置き換える。
// 使い方は今まで通り（<option> を子に置き、value / onChange(e.target.value)）。
interface SelectOptionItem {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
}

function optionLabel(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(optionLabel).join('');
  if (isValidElement(node)) return optionLabel((node.props as { children?: ReactNode }).children);
  return '';
}

function collectOptions(children: ReactNode, group?: string): SelectOptionItem[] {
  const items: SelectOptionItem[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const el = child as ReactElement<{ value?: string | number; disabled?: boolean; label?: string; children?: ReactNode }>;
    if (el.type === 'optgroup') {
      items.push(...collectOptions(el.props.children, el.props.label));
    } else if (el.type === 'option') {
      const label = optionLabel(el.props.children);
      items.push({
        value: el.props.value != null ? String(el.props.value) : label,
        label,
        disabled: !!el.props.disabled,
        group,
      });
    }
  });
  return items;
}

export function Select({
  className = '',
  children,
  value,
  defaultValue,
  onChange,
  onBlur,
  onFocus,
  disabled = false,
  id,
  name,
  required,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  title,
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const options = useMemo(() => collectOptions(children), [children]);
  const [uncontrolled, setUncontrolled] = useState(
    defaultValue != null ? String(defaultValue) : (options[0]?.value ?? ''),
  );
  const current = value != null ? String(value) : uncontrolled;
  const selectedIndex = options.findIndex((o) => o.value === current);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [dropUp, setDropUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const typeaheadRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const rest = className.split(/\s+/).filter((token) => token && token !== 'form-select');

  const openList = () => {
    if (disabled) return;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 260 && rect.top > spaceBelow);
    }
    setHighlight(selectedIndex >= 0 && !options[selectedIndex]?.disabled
      ? selectedIndex
      : options.findIndex((o) => !o.disabled));
    setOpen(true);
  };
  const closeList = () => setOpen(false);

  const choose = (index: number) => {
    const option = options[index];
    if (!option || option.disabled) return;
    if (value == null) setUncontrolled(option.value);
    closeList();
    if (option.value !== current) {
      const target = { value: option.value, name: name ?? '' };
      onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
    }
    buttonRef.current?.focus();
  };

  const moveHighlight = (delta: number) => {
    if (options.length === 0) return;
    let next = highlight;
    for (let i = 0; i < options.length; i += 1) {
      next = (next + delta + options.length) % options.length;
      if (!options[next].disabled) break;
    }
    setHighlight(next);
  };

  // 外クリックで閉じる
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) closeList();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // ハイライト中の項目が見える位置までスクロールする
  useEffect(() => {
    if (!open || highlight < 0) return;
    listRef.current
      ?.querySelector(`[data-index="${highlight}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, highlight]);

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); moveHighlight(1); break;
      case 'ArrowUp': e.preventDefault(); moveHighlight(-1); break;
      case 'Home': e.preventDefault(); setHighlight(options.findIndex((o) => !o.disabled)); break;
      case 'End': {
        e.preventDefault();
        for (let i = options.length - 1; i >= 0; i -= 1) {
          if (!options[i].disabled) { setHighlight(i); break; }
        }
        break;
      }
      case 'Enter':
      case ' ': e.preventDefault(); choose(highlight); break;
      case 'Escape': e.preventDefault(); closeList(); break;
      case 'Tab': closeList(); break;
      default: {
        // 文字入力で前方一致ジャンプ（標準selectと同じ感覚）
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const now = Date.now();
          const prev = now - typeaheadRef.current.at < 700 ? typeaheadRef.current.text : '';
          const text = prev + e.key.toLowerCase();
          typeaheadRef.current = { text, at: now };
          const found = options.findIndex(
            (o) => !o.disabled && o.label.toLowerCase().startsWith(text),
          );
          if (found >= 0) setHighlight(found);
        }
      }
    }
  };

  return (
    <div ref={rootRef} className={['custom-select', ...rest].join(' ')}>
      {name ? <input type="hidden" name={name} value={current} required={required} /> : null}
      <button
        ref={buttonRef}
        type="button"
        id={id}
        title={title}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && highlight >= 0 ? `${listId}-${highlight}` : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        className="form-select custom-select-button"
        onClick={() => (open ? closeList() : openList())}
        onKeyDown={handleKeyDown}
        onBlur={onBlur as unknown as React.FocusEventHandler<HTMLButtonElement>}
        onFocus={onFocus as unknown as React.FocusEventHandler<HTMLButtonElement>}
      >
        <span className="custom-select-label">{selected?.label ?? ''}</span>
        <span aria-hidden="true" className={`custom-select-arrow${open ? ' is-open' : ''}`} />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          className={`custom-select-list${dropUp ? ' is-up' : ''}`}
        >
          {options.map((option, index) => {
            const showGroup = option.group && option.group !== options[index - 1]?.group;
            const isSelected = index === selectedIndex;
            const isHighlighted = index === highlight;
            return (
              <li key={`${option.value}-${index}`} role="presentation">
                {showGroup && <div className="custom-select-group" aria-hidden="true">{option.group}</div>}
                <div
                  id={`${listId}-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={option.disabled || undefined}
                  className={[
                    'custom-select-option',
                    isSelected ? 'is-selected' : '',
                    isHighlighted ? 'is-highlighted' : '',
                    option.disabled ? 'is-disabled' : '',
                  ].filter(Boolean).join(' ')}
                  onMouseEnter={() => { if (!option.disabled) setHighlight(index); }}
                  onClick={() => choose(index)}
                >
                  <span className="custom-select-option-label">{option.label}</span>
                  {isSelected && <span aria-hidden="true" className="custom-select-check">✓</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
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
