// Danh sách ô lớn dẫn tới các trang (dùng ở Sổ sách và trang Tôi)
import { Link, useOutletContext } from 'react-router-dom';
import { Icon } from '../Icon.jsx';

export default function PageLinks({ pages }) {
  const { badges } = useOutletContext();
  return (
    <div className="page-links">
      {pages.map((p) => (
        <Link key={p.to} to={p.to} className="card page-link">
          <span className="page-icon"><Icon name={p.icon} />{badges[p.to] > 0 && <span className="count">{badges[p.to]}</span>}</span>
          <span className="grow"><b>{p.label}</b>{p.hint && <small>{p.hint}</small>}</span>
          <Icon name="chevron-right" />
        </Link>
      ))}
    </div>
  );
}
