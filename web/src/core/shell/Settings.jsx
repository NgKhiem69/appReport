// Bảng Cài đặt giao diện: màu chủ đạo, nền sáng / tối, kiểu thanh tab (điện thoại), ngôn ngữ
import { Icon } from '../Icon.jsx';
import Sheet from '../Sheet.jsx';
import { BARS, COLORS, LANGS, MODES, setLang, setPref, usePrefs } from '../prefs.js';
import { t } from '../lang/index.js';

function Choice({ name, value, options, onPick = (k) => setPref(name, k) }) {
  return (
    <div className="switch">
      {options.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)}>{t(label)}</button>
      ))}
    </div>
  );
}

export default function Settings({ manager, onClose }) {
  const prefs = usePrefs();
  return (
    <Sheet title={t('Cài đặt')} onClose={onClose}>
      <section>
        <p>{t('Ngôn ngữ')}</p>
        <Choice value={prefs.lang} options={LANGS} onPick={setLang} />
        <p className="muted small set-hint">{t('Đổi ngôn ngữ thì trang tải lại. Lưu phần đang nhập trước khi đổi.')}</p>
      </section>
      <section>
        <p>{t('Màu chủ đạo')}</p>
        <div className="swatches">
          {Object.entries(COLORS).map(([k, [ac, aci, , label]]) => (
            <button key={k} type="button" aria-pressed={prefs.color === k} onClick={() => setPref('color', k)}>
              <i style={{ background: ac, color: aci }}><Icon name="check-lg" /></i>
              {t(label)}
            </button>
          ))}
        </div>
      </section>
      <section>
        <p>{t('Nền')}</p>
        <Choice name="mode" value={prefs.mode} options={MODES} />
      </section>
      {!manager && (
        <section className="only-phone">
          <p>{t('Kiểu thanh dưới cùng')}</p>
          <Choice name="bar" value={prefs.bar} options={BARS} />
        </section>
      )}
      <div className="muted small">{t('Lựa chọn được nhớ riêng trên máy này.')}</div>
    </Sheet>
  );
}
