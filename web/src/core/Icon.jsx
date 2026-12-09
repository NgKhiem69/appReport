// Icon Bootstrap: <Icon name="house" /> → <i class="bi bi-house">
export function Icon({ name, className = '' }) {
  return <i className={`bi bi-${name} ${className}`.trim()} aria-hidden="true" />;
}

// Thông báo kết quả: chuỗi bắt đầu bằng ERR là lỗi
export const ERR = '\u0000';
export function Msg({ text }) {
  if (!text) return null;
  const isErr = text.startsWith(ERR);
  return (
    <div className={isErr ? 'error' : 'ok'}>
      <Icon name={isErr ? 'x-circle-fill' : 'check-circle-fill'} /> {isErr ? text.slice(1) : text}
    </div>
  );
}
