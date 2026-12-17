import { useCallback, useEffect, useState } from 'react';

// 発表用ガイドツアー（外部ライブラリなし）。
// data-tour="<id>" の要素を順番にハイライトし、説明を画面下部に表示する。
// 吹き出しを固定位置にすることで、スマホでも崩れないようにしている。

export interface TourStep {
  targetId: string;
  // 対象が別タブにある場合に切り替えるタブ名（親側で解釈する）
  tab?: string;
  title: string;
  body: string;
}

interface GuidedTourProps {
  steps: TourStep[];
  open: boolean;
  onClose: () => void;
  // ステップが変わるたびに呼ばれる（タブ切り替え用）
  onStepChange?: (step: TourStep, index: number) => void;
}

export default function GuidedTour({ steps, open, onClose, onStepChange }: GuidedTourProps) {
  const [index, setIndex] = useState(0);
  // スポットライト（対象の周りを暗くする）の位置
  const [spot, setSpot] = useState<{ top: number; left: number; width: number; height: number } | null>(null);

  const updateSpot = useCallback(() => {
    const step = steps[index];
    if (!step) { setSpot(null); return; }
    const el = document.querySelector(`[data-tour="${step.targetId}"]`) as HTMLElement | null;
    if (!el) { setSpot(null); return; }
    const r = el.getBoundingClientRect();
    const pad = 8;
    setSpot({ top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 });
  }, [steps, index]);

  const clearHighlight = useCallback(() => {
    document.querySelectorAll('[data-tour-active="true"]').forEach((el) => {
      el.removeAttribute('data-tour-active');
      (el as HTMLElement).style.outline = '';
      (el as HTMLElement).style.outlineOffset = '';
      (el as HTMLElement).style.boxShadow = '';
    });
  }, []);

  const close = useCallback(() => {
    clearHighlight();
    setIndex(0);
    onClose();
  }, [clearHighlight, onClose]);

  // 現在のステップの要素へスクロールしてハイライトする
  // （開くたびに最初からになるよう、親側で開いている間だけマウントする）
  useEffect(() => {
    if (!open) return;
    clearHighlight();
    const step = steps[index];
    if (!step) return;
    // 対象タブへ切り替えてもらい、描画後に要素を探す
    onStepChange?.(step, index);
    let timer: number | undefined;
    let stop: number | undefined;
    const start = window.setTimeout(() => {
      const el = document.querySelector(`[data-tour="${step.targetId}"]`) as HTMLElement | null;
      if (!el) return;
      el.setAttribute('data-tour-active', 'true');
      el.style.outline = '3px solid #2563eb';
      el.style.outlineOffset = '4px';
      el.style.boxShadow = '0 0 0 6px rgba(37, 99, 235, 0.25)';
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      updateSpot();
      // スムーズスクロール中もスポットライトが対象に追従するよう少しの間更新する
      timer = window.setInterval(updateSpot, 50);
      stop = window.setTimeout(() => window.clearInterval(timer), 800);
    }, 80);
    return () => {
      window.clearTimeout(start);
      if (timer !== undefined) window.clearInterval(timer);
      if (stop !== undefined) window.clearTimeout(stop);
    };
    // onStepChange は親で毎回作り直されるため依存に入れない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, steps, clearHighlight, updateSpot]);

  // スクロール・リサイズ時もスポットライトを対象に合わせる
  useEffect(() => {
    if (!open) return;
    window.addEventListener('scroll', updateSpot, true);
    window.addEventListener('resize', updateSpot);
    return () => {
      window.removeEventListener('scroll', updateSpot, true);
      window.removeEventListener('resize', updateSpot);
    };
  }, [open, updateSpot]);

  // Escキーで閉じる
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!open || steps.length === 0) return null;
  const step = steps[index];
  const isLast = index === steps.length - 1;

  return (
    <>
      {/* スポットライト: 対象の周りだけ暗くして、対象を明るく目立たせる */}
      {spot && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-40 rounded-xl"
          style={{
            top: spot.top,
            left: spot.left,
            width: spot.width,
            height: spot.height,
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.65)',
            transition: 'top 0.3s ease, left 0.3s ease, width 0.3s ease, height 0.3s ease',
          }}
        />
      )}
    <div
      role="dialog"
      aria-label="使い方ガイド"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-xl border border-blue-300 bg-white p-4 shadow-2xl dark:border-blue-700 dark:bg-slate-800 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
    >
      <div className="mb-1 flex items-start justify-between gap-3">
        <h3 className="font-bold">{step.title}</h3>
        <button
          type="button"
          onClick={close}
          aria-label="ガイドを閉じる"
          className="shrink-0 rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          ✕
        </button>
      </div>
      <p className="mb-3 text-sm leading-relaxed">{step.body}</p>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {index + 1} / {steps.length}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="btn btn-sm btn-secondary disabled:opacity-50"
          >
            戻る
          </button>
          {isLast ? (
            <button type="button" onClick={close} className="btn btn-sm btn-primary">
              終わる
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
              className="btn btn-sm btn-primary"
            >
              次へ
            </button>
          )}
        </div>
      </div>
    </div>
    </>
  );
}
