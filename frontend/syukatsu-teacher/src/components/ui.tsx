import type { ButtonHTMLAttributes, SelectHTMLAttributes } from 'react';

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
