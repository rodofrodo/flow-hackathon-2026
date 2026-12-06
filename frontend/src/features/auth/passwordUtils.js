export const STRENGTH_META = {
  0: { label: "Wpisz hasło", cls: "" },
  1: { label: "Słabe", cls: "lvl-1" },
  2: { label: "Średnie", cls: "lvl-2" },
  3: { label: "Dobre", cls: "lvl-3" },
  4: { label: "Silne", cls: "lvl-4" },
};

export function evaluatePassword(pwd) {
  const hasMinLength = pwd.length >= 8;
  const hasDigit = /\d/.test(pwd);
  const hasUpper = /[A-ZĄĆĘŁŃÓŚŹŻ]/.test(pwd);
  const hasLong = pwd.length >= 12;

  let score = 0;
  if (pwd.length > 0) {
    score = 1;
    if (hasMinLength) score = 2;
    if (hasMinLength && (hasDigit || hasUpper)) score = 3;
    if (hasMinLength && hasDigit && (hasUpper || hasLong)) score = 4;
  }

  return { score, hasMinLength, hasDigit, hasUpper };
}
