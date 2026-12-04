export const AUTH_STORAGE_KEY = 'baolinguo_kids_auth_user_v1';

// Chỉ cho phép đúng 2 tài khoản cố định này đăng nhập
export const ALLOWED_ACCOUNTS = [
  {
    username: 'Thịnh',
    password: 'thinhgia123',
    displayName: 'Người tạo trò chơi',
    role: 'creator',
  },
  {
    username: 'Thảo',
    password: 'thaoxinh1027',
    displayName: 'Người đồng hành / Giáo viên',
    role: 'partner',
  },
];

export function loadSavedAuthUser() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const matched = ALLOWED_ACCOUNTS.find(
      (acc) =>
        acc.username.toLowerCase() === String(parsed?.username || '').trim().toLowerCase() &&
        acc.password === parsed?.password
    );
    return matched || null;
  } catch {
    return null;
  }
}