// Điểm khởi động web React
// Kiểu chung phải nạp trước App để file CSS của từng trang ghi đè được
import 'bootstrap-icons/font/bootstrap-icons.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './core/theme.css';
import './core/styles.css';
import './core/shell/shell.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './core/App.jsx';
import { applyPrefs } from './core/prefs.js';
import { t } from './core/lang/index.js';

applyPrefs(); // áp màu người dùng đã chọn trước khi vẽ, tránh nháy màu
document.title = t('Hệ thống quản trị');

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
