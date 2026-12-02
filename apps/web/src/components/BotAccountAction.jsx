import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../state/contexts';

export default function BotAccountAction({ action }) {
  const { user, setUser } = useAuth();
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  async function save(body) {
    setBusy(true); setError('');
    try {
      if (action === 'password') {
        await api('/auth/password', { method: 'POST', body });
        setUser(null);
      } else {
        setUser((await api('/auth/me', { method: 'PATCH', body })).user);
        setReview(null); setStatus('Đã cập nhật hồ sơ của bạn.');
      }
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }
  if (!user) return <p><Link to="/dang-nhap">Đăng nhập để tiếp tục</Link></p>;
  if (action === 'password' && !user.hasPassword) return <p><Link to="/quen-mat-khau">Gửi email thiết lập mật khẩu</Link></p>;
  return <section aria-label={action === 'password' ? 'Đổi mật khẩu bảo mật' : 'Cập nhật hồ sơ qua Hyper Bot'}>
    {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
    {review ? <div><p>Xác nhận lưu: <strong>{review.fullName}</strong> · {review.phone}</p>
      <button type="button" disabled={busy} onClick={() => save(review)}>Xác nhận lưu hồ sơ</button>{' '}
      <button type="button" disabled={busy} onClick={() => setReview(null)}>Quay lại chỉnh sửa</button></div>
      : <form onSubmit={event => {
        event.preventDefault();
        const body = Object.fromEntries(new FormData(event.currentTarget));
        if (action === 'profile') setReview(body);
        else { save(body); event.currentTarget.reset(); }
      }}>
        {action === 'password' ? <>
          <p>Mật khẩu chỉ gửi đến máy chủ HyperGear qua kết nối HTTPS, không gửi đến Gemini hoặc lưu trong hội thoại.</p>
          {[['currentPassword', 'Mật khẩu hiện tại'], ['password', 'Mật khẩu mới'], ['confirmPassword', 'Xác nhận mật khẩu mới']].map(([name, label]) =>
            <label key={name} className="d-block mb-2">{label}<input className="form-control" type="password" name={name} autoComplete={name === 'currentPassword' ? 'current-password' : 'new-password'} required maxLength={128} /></label>)}
          <p>Nhấn xác nhận sẽ đổi mật khẩu và đăng xuất tất cả phiên.</p>
          <button disabled={busy}>Xác nhận đổi mật khẩu</button>
        </> : <>
          <label className="d-block mb-2">Họ và tên<input className="form-control" name="fullName" defaultValue={user.fullName} required minLength={2} maxLength={100} /></label>
          <label className="d-block mb-2">Số điện thoại<input className="form-control" name="phone" defaultValue={user.phone} required type="tel" /></label>
          <button disabled={busy}>Xem lại thay đổi hồ sơ</button>
        </>}
      </form>}
  </section>;
}
