// Tải bảng thành file CSV mở được bằng Excel, giữ đúng dấu tiếng Việt
const cell = (v) => {
  if (typeof v === 'number') return String(v);
  const s = String(v ?? '');
  // Chữ bắt đầu bằng = + - @ có thể bị Excel hiểu là công thức, thêm dấu nháy phía trước
  return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""') + '"';
};
export const toCsv = (rows) => '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n');

export function downloadCsv(name, rows) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
