// Thẻ tài khoản Zalo gửi tin: trạng thái, mã QR đăng nhập, đăng xuất (chỉ quản trị)
import { Icon } from '../../core/Icon.jsx';
import { t, ts } from '../../core/lang/index.js';

const STATUS = {
  disconnected: [t('Chưa kết nối'), 'red'],
  connecting: [t('Đang kết nối'), 'yellow'],
  qr: [t('Chờ quét mã'), 'yellow'],
  scanned: [t('Chờ xác nhận'), 'yellow'],
  connected: [t('Đã kết nối'), 'green'],
  error: [t('Lỗi'), 'red'],
};

export default function ZaloAccount({ zalo: z, canLogin, waiting, act }) {
  const [label, color] = STATUS[z.status] || [z.status, 'gray'];
  const on = z.status === 'connected';
  const logout = () => confirm(t('Đăng xuất Zalo? Mọi tin tự động vào nhóm sẽ dừng cho đến khi đăng nhập lại.')) && act('logout');
  return (
    <div className="card zalo-account">
      <header>
        <div className="grow">
          <h3>{t('Tài khoản gửi tin')}</h3>
          <span className="muted">{on ? z.account?.name || t('Bot của quán') : waiting ? t('Đang đăng nhập') : t('Tin tự động đang dừng')}</span>
        </div>
        <span className={'badge ' + color}>{label}</span>
      </header>
      {z.error && <div className="error">{ts(z.error)}</div>}
      {z.status === 'qr' && z.qrImage && (
        <div className="zalo-qr">
          <img src={z.qrImage} alt={t('Mã QR đăng nhập Zalo')} />
          <p className="muted">{t('Mở Zalo trên điện thoại của bot, chọn quét QR rồi quét mã này.')}</p>
        </div>
      )}
      {z.status === 'scanned' && <div className="ok">{z.scannedBy} {t('đã quét. Bấm xác nhận đăng nhập trên điện thoại.')}</div>}
      {canLogin ? (
        <div className="seg">
          {(z.status === 'disconnected' || z.status === 'error') && <button className="btn primary" onClick={() => act('login')}><Icon name="qr-code-scan" /> {t('Lấy mã QR đăng nhập')}</button>}
          {waiting && <button className="btn" onClick={() => act('cancel')}>{t('Hủy')}</button>}
          {(on || z.has_saved_session) && <button className="btn danger" onClick={logout}><Icon name="box-arrow-right" /> {t('Đăng xuất Zalo')}</button>}
        </div>
      ) : (
        !on && <p className="muted">{t('Nhờ tài khoản Quản trị đăng nhập Zalo.')}</p>
      )}
      <div className="notice warn">{t('Đây là kết nối không chính thức, Zalo có thể khóa tài khoản. Nên dùng số điện thoại riêng cho bot và thêm bot vào nhóm của từng chi nhánh.')}</div>
    </div>
  );
}
