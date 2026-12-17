import { createContext } from 'react';
import type { AuthUser, UserRole } from '../types';

// ログイン入口（教員／生徒）とアカウントの role が合わなかったときのエラー。
// ログイン画面はこれを見て「生徒ログインから入ってください」等を表示する。
export class RoleMismatchError extends Error {
  // 実際のアカウントの role
  readonly actualRole: UserRole;

  constructor(actualRole: UserRole) {
    super('role mismatch');
    this.name = 'RoleMismatchError';
    this.actualRole = actualRole;
  }
}

// Supabaseモードで、ログインはできたが profiles 行が無い／読めない
// ときのエラー（アカウント作成途中の状態など）。ログイン画面は
// これを見て、管理者に確認するよう案内する。
export class ProfileNotFoundError extends Error {
  constructor() {
    super('profile not found');
    this.name = 'ProfileNotFoundError';
  }
}

// ログイン状態の入れ物（React Context）。
// コンポーネントとは別ファイルにしている（Fast refresh の警告を避けるため）。
export interface AuthContextValue {
  // ログイン中のユーザー。ログインしてなければ null。
  user: AuthUser | null;
  // ログイン状態の復元中かどうか。
  // Supabaseモードではセッション確認が非同期のため、復元が終わるまで
  // true になる（この間はログイン画面へ飛ばさない）。
  // Expressモードでは localStorage から同期的に復元するので常に false。
  loading: boolean;
  // expectedRole はログイン入口の役割（教員ログインなら 'teacher'）。
  // アカウントの role と合わなければ RoleMismatchError を投げ、
  // トークンは保存しない（ログイン状態にもならない）。
  login: (email: string, password: string, expectedRole: Exclude<UserRole, 'admin'>) => Promise<AuthUser>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
