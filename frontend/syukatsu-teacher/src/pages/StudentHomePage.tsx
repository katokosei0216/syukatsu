import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';

// 生徒用トップ（/student）の仮画面。
// 生徒側の機能（志望企業の登録・選考メモ等）は生徒担当がここから作る想定で、
// 今は名前表示とログアウトだけ置いてある。
function StudentHomePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="card" style={{ maxWidth: 560, margin: '48px auto' }}>
      <div className="card-header">
        <h2 className="card-title">生徒画面</h2>
      </div>
      <div className="card-body">
        <p>{user ? `${user.name} さん、こんにちは。` : 'こんにちは。'}</p>
        <p className="mt-2">生徒画面は準備中です。</p>
        <p className="mt-2 text-sm">
          志望企業の登録や選考メモの記録は、今後ここから使えるようになります。
        </p>
        <button
          type="button"
          className="btn btn-secondary mt-4"
          onClick={handleLogout}
        >
          ログアウト
        </button>
      </div>
    </div>
  );
}

export default StudentHomePage;
