// 日付・日時の表示変換。
// Supabase の列型に合わせた2種類だけを用意する:
// - date 型（next_selection_date / next_guidance_date、null 可）
// - timestamptz 型（created_at）

// date 型は 'YYYY-MM-DD' 文字列で返る。タイムゾーン変換を挟むと
// 日付がずれることがあるため、文字列のまま分解して表示する。
// null（未定）のときは '未定' と出す。
export function formatDateOnly(value: string | null): string {
  if (!value) {
    return '未定';
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) {
    return value;
  }
  const [, year, month, day] = match;
  return `${year}年${Number(month)}月${Number(day)}日`;
}

// timestamptz は ISO 文字列で返る。Asia/Tokyo に変換して表示する。
export function formatDateTimeTokyo(value: string | null): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
