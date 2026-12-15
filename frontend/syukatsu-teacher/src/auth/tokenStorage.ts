import type { AuthUser } from '../types';

// トークンとユーザー情報の保存場所（localStorage）
// client.ts（APIのインターセプター）からも使うため、API呼び出しを含まない
// 別ファイルにしている（client.ts と auth.ts の循環importを避けるため）。

const TOKEN_KEY = 'syukatsu-token';
const USER_KEY = 'syukatsu-user';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // 書けなくても落ちない
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // 消せなくても落ちない
  }
}

// 保存したユーザー情報を読む。形がおかしければ null（壊れた保存は無視する）
export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const u = parsed as Partial<AuthUser>;
    // id は Expressモードでは数値、Supabaseモードでは uuid 文字列
    if (typeof u.id !== 'number' && typeof u.id !== 'string') return null;
    if (typeof u.email !== 'string') return null;
    if (typeof u.name !== 'string') return null;
    if (u.role !== 'teacher' && u.role !== 'student') return null;
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      student_id: typeof u.student_id === 'number' ? u.student_id : null,
    };
  } catch {
    return null;
  }
}

export function setStoredUser(user: AuthUser): void {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // 書けなくても落ちない
  }
}

export function clearStoredUser(): void {
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    // 消せなくても落ちない
  }
}

// トークンとユーザー情報を両方消す（ログアウト・認証切れ用）
export function clearAuth(): void {
  clearToken();
  clearStoredUser();
}
