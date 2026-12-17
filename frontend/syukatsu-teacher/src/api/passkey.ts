import { apiPost } from './client';
import type { LoginResponse } from '../types';

// 管理者パスキー（WebAuthn）。
// ブラウザ標準の navigator.credentials を使う（追加ライブラリなし）。
// スマホのパスキー（顔認証・指紋）で管理者ログイン／登録する。

function base64UrlToBuffer(value: string): ArrayBuffer {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
    .padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

interface CredentialDescriptorJson {
  id: string;
  type: 'public-key';
  transports?: AuthenticatorTransport[];
}

function toDescriptors(
  list?: CredentialDescriptorJson[],
): PublicKeyCredentialDescriptor[] | undefined {
  return list?.map((cred) => ({
    id: base64UrlToBuffer(cred.id),
    type: 'public-key' as const,
    transports: cred.transports,
  }));
}

export function isPasskeySupported(): boolean {
  return typeof window !== 'undefined'
    && 'PublicKeyCredential' in window
    && !!navigator.credentials;
}

// 管理者ログイン済みの状態で、この端末／スマホのパスキーを登録する
export async function registerAdminPasskey(): Promise<void> {
  const { challengeId, options } = await apiPost<{
    challengeId: string;
    options: {
      challenge: string;
      rp: PublicKeyCredentialRpEntity;
      user: { id: string; name: string; displayName: string };
      pubKeyCredParams: PublicKeyCredentialParameters[];
      timeout?: number;
      excludeCredentials?: CredentialDescriptorJson[];
      authenticatorSelection?: AuthenticatorSelectionCriteria;
      attestation?: AttestationConveyancePreference;
    };
  }>('/auth/passkey/register/options', {});

  const credential = await navigator.credentials.create({
    publicKey: {
      challenge: base64UrlToBuffer(options.challenge),
      rp: options.rp,
      user: {
        id: base64UrlToBuffer(options.user.id),
        name: options.user.name,
        displayName: options.user.displayName,
      },
      pubKeyCredParams: options.pubKeyCredParams,
      timeout: options.timeout,
      excludeCredentials: toDescriptors(options.excludeCredentials),
      authenticatorSelection: options.authenticatorSelection,
      attestation: options.attestation,
    },
  }) as PublicKeyCredential | null;
  if (!credential) throw new Error('パスキーを作成できませんでした');
  const response = credential.response as AuthenticatorAttestationResponse;

  await apiPost('/auth/passkey/register/verify', {
    challengeId,
    response: {
      id: credential.id,
      rawId: bufferToBase64Url(credential.rawId),
      type: credential.type,
      authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
      clientExtensionResults: credential.getClientExtensionResults(),
      response: {
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        attestationObject: bufferToBase64Url(response.attestationObject),
        transports: typeof response.getTransports === 'function'
          ? response.getTransports()
          : undefined,
      },
    },
  });
}

// パスキーで管理者ログインする（メールは任意。空ならスマホのパスキー一覧から選ぶ）
export async function loginWithAdminPasskey(email?: string): Promise<LoginResponse> {
  const { challengeId, options } = await apiPost<{
    challengeId: string;
    options: {
      challenge: string;
      timeout?: number;
      rpId?: string;
      allowCredentials?: CredentialDescriptorJson[];
      userVerification?: UserVerificationRequirement;
    };
  }>('/auth/passkey/login/options', { email: email?.trim() || undefined });

  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToBuffer(options.challenge),
      timeout: options.timeout,
      rpId: options.rpId,
      allowCredentials: toDescriptors(options.allowCredentials),
      userVerification: options.userVerification,
    },
  }) as PublicKeyCredential | null;
  if (!credential) throw new Error('パスキーを確認できませんでした');
  const response = credential.response as AuthenticatorAssertionResponse;

  return apiPost<LoginResponse>('/auth/passkey/login/verify', {
    challengeId,
    response: {
      id: credential.id,
      rawId: bufferToBase64Url(credential.rawId),
      type: credential.type,
      authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
      clientExtensionResults: credential.getClientExtensionResults(),
      response: {
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        authenticatorData: bufferToBase64Url(response.authenticatorData),
        signature: bufferToBase64Url(response.signature),
        userHandle: response.userHandle
          ? bufferToBase64Url(response.userHandle)
          : undefined,
      },
    },
  });
}
