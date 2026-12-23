// Trang Sổ sách (nút thứ 2 của thanh tab): chọn sổ tồn bar, sổ tồn quầy hoặc thu ngân
import { useAuth } from '../../core/App.jsx';
import { bookPages } from '../../core/shell/nav.js';
import PageLinks from '../../core/shell/PageLinks.jsx';

export default function Books() {
  const { user } = useAuth();
  return <PageLinks pages={bookPages(user)} />;
}
