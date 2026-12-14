import { createContext } from 'react';
import type { AuthUser } from '../types';

// ログイン状態の入れ物（React Context）。
// コンポーネントとは別ファイルにしている（Fast refresh の警告を避けるため）。
export interface AuthContextValue {
  // ログイン中のユーザー。ログインしてなければ null。
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
