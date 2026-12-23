// Trang Sổ sách (nút thứ 2 của thanh tab): chọn sổ tồn bar, sổ tồn quầy hoặc thu ngân
import { Navigate, useOutletContext } from 'react-router-dom';
import PageLinks from '../../core/shell/PageLinks.jsx';

export default function Books() {
  const { books } = useOutletContext();
  return books.length ? <PageLinks pages={books} /> : <Navigate to="/" replace />;
}
