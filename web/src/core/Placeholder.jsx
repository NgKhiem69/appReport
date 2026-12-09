import { Icon } from './Icon.jsx';

export default function Placeholder({ title }) {
  return (
    <div className="card empty-page">
      <div className="empty-icon"><Icon name="journal-text" /></div>
      <h3>{title}</h3>
      <p className="muted">Trang đang chờ thông tin để hoàn thiện.</p>
    </div>
  );
}
