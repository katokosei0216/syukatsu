import { apiGet, apiPost, apiPut, apiDelete } from './client';
import type {
  Account,
  AccountActionResponse,
  CreateAccountRequest,
  ResetPasswordRequest,
} from '../types';
import API from './endpoints';

// アカウント管理API（教員専用）。トークンは client が自動で付ける。

// アカウント一覧を取得（password_hash は含まれない）
export async function getAccounts(): Promise<Account[]> {
  return apiGet<Account[]>(API.ACCOUNTS.LIST);
}

// アカウントを作成する。メール重複はサーバーが409を返す
export async function createAccount(data: CreateAccountRequest): Promise<Account> {
  return apiPost<Account>(API.ACCOUNTS.CREATE, data);
}

// 教員によるパスワード再設定（現在のパスワードは不要）
export async function resetAccountPassword(
  accountId: number,
  newPassword: string,
): Promise<AccountActionResponse> {
  const body: ResetPasswordRequest = { newPassword };
  return apiPut<AccountActionResponse>(API.ACCOUNTS.RESET_PASSWORD(accountId), body);
}

// アカウントを削除する（学生データ自体は消えない）
export async function deleteAccount(accountId: number): Promise<AccountActionResponse> {
  return apiDelete<AccountActionResponse>(API.ACCOUNTS.DELETE(accountId));
}
