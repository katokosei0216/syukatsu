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

// ログイン状態の入れ物（React Context）。
// コンポーネントとは別ファイルにしている（Fast refresh の警告を避けるため）。
export interface AuthContextValue {
  // ログイン中のユーザー。ログインしてなければ null。
  user: AuthUser | null;
  // expectedRole はログイン入口の役割（教員ログインなら 'teacher'）。
  // アカウントの role と合わなければ RoleMismatchError を投げ、
  // トークンは保存しない（ログイン状態にもならない）。
  login: (email: string, password: string, expectedRole: Exclude<UserRole, 'admin'>) => Promise<AuthUser>;
  // 管理者パスキーでログインする（メールは任意）
  loginWithPasskey: (email?: string) => Promise<AuthUser>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
