// APIエンドポイント定義（生徒アプリで使うものだけ）

// 認証関連
const AUTH = {
  LOGIN: '/auth/login',
  ME: '/auth/me',
  CHANGE_PASSWORD: '/auth/password',
};

// 全てのAPIパス
export const API = {
  AUTH,
};

export default API;
