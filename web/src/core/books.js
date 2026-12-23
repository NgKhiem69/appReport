// Công tắc 3 sổ (bar, quay, cash) của từng chi nhánh, máy chủ gửi kèm người đăng nhập trong user.books
/** Sổ có đang dùng không. branchId '' = mọi chi nhánh: còn 1 chi nhánh dùng là vẫn hiện */
export function bookOn(user, key, branchId = user.branch_id) {
  const all = user.books || {};
  if (branchId) return all[branchId]?.[key] ?? true;
  const list = Object.values(all);
  return !list.length || list.some((b) => b[key]);
}
