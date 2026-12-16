import { NavLink } from 'react-router-dom';
import '../student.css';

export default function StudentNav() {
  return (
    <nav
      className="student-nav"
      aria-label="生徒メニュー"
    >
      <NavLink to="/" end>
        ホーム
      </NavLink>

      <NavLink to="/companies">
        志望企業管理
      </NavLink>

      <NavLink to="/memos">
        選考メモ管理
      </NavLink>

      <NavLink to="/change-password">
        パスワード変更
      </NavLink>
    </nav>
  );
}