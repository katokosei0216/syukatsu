import { useContext } from 'react';
import { AuthContext, type AuthContextValue } from './AuthContext';

// ログイン状態を使うためのフック（AuthProvider の中で使うこと）
// Fast refresh の警告を避けるため、コンポーネントとは別ファイルにしている。
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth は AuthProvider の中で使うこと');
  }
  return ctx;
}
