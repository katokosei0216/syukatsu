import { apiGet, apiPost, apiPut, apiDelete } from './client';
import type {
  Account,
  AccountActionResponse,
  CreateAccountRequest,
  ResetPasswordRequest,
} from '../types';
import API from './endpoints';
import { isSupabaseMode } from '../lib/supabase';

// アカウント管理API（教員専用）。トークンは client が自動で付ける。
// Supabaseモード（公開デモ）ではアカウント管理は使えない
// （画面側でも使えない旨を表示する。ここでも念のため止める）。

function assertAccountsAvailable(): void {
  if (isSupabaseMode) {
    throw new Error('公開デモではアカウント管理は使えません');
  }
}

// アカウント一覧を取得（password_hash は含まれない）
export async function getAccounts(): Promise<Account[]> {
  assertAccountsAvailable();
  return apiGet<Account[]>(API.ACCOUNTS.LIST);
}

// アカウントを作成する。メール重複はサーバーが409を返す
export async function createAccount(data: CreateAccountRequest): Promise<Account> {
  assertAccountsAvailable();
  return apiPost<Account>(API.ACCOUNTS.CREATE, data);
}

// 教員によるパスワード再設定（現在のパスワードは不要）
export async function resetAccountPassword(
  accountId: number,
  newPassword: string,
): Promise<AccountActionResponse> {
  assertAccountsAvailable();
  const body: ResetPasswordRequest = { newPassword };
  return apiPut<AccountActionResponse>(API.ACCOUNTS.RESET_PASSWORD(accountId), body);
}

// アカウントを削除する（学生データ自体は消えない）
export async function deleteAccount(accountId: number): Promise<AccountActionResponse> {
  assertAccountsAvailable();
  return apiDelete<AccountActionResponse>(API.ACCOUNTS.DELETE(accountId));
}
