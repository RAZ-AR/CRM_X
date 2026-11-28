export const MIN_PASSWORD = 8;

/** Стартовый пароль для нового человека: 10 символов без похожих (0/O, 1/l). */
export function randomPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => abc[n % abc.length]).join("");
}

export function loginTaken(users: { id?: string; email: string }[], login: string, exceptId?: string) {
  const v = login.trim();
  return users.some((u) => sameLogin(u.email, v) && u.id !== exceptId);
}

/** Логин: имя латиницей/кириллицей, цифры, 2–32 символа. */
export function isValidLogin(value: string) {
  return /^[\p{L}\d._-]{2,32}$/u.test(value.trim());
}

/** Пароль: от 8 символов. Короткие коды перебираются за часы. */
export function isValidPassword(value: string) {
  const v = value.trim();
  return v.length >= MIN_PASSWORD && v.length <= 64;
}

export function sameLogin(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
