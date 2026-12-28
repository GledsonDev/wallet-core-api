export interface PasswordCheckItem {
  id: string;
  label: string;
  ok: boolean;
}

function hasNumericSeq(s: string, minLen: number): boolean {
  let inc = 1;
  let dec = 1;
  for (let i = 1; i < s.length; i++) {
    const a = s.charCodeAt(i - 1);
    const b = s.charCodeAt(i);
    if (a >= 48 && a <= 57 && b >= 48 && b <= 57) {
      inc = b - a === 1 ? inc + 1 : 1;
      dec = b - a === -1 ? dec + 1 : 1;
      if (inc >= minLen || dec >= minLen) return true;
    } else {
      inc = 1;
      dec = 1;
    }
  }
  return false;
}

function hasAlphaSeq(lower: string, minLen: number): boolean {
  let inc = 1;
  let dec = 1;
  for (let i = 1; i < lower.length; i++) {
    const a = lower.charCodeAt(i - 1);
    const b = lower.charCodeAt(i);
    if (a >= 97 && a <= 122 && b >= 97 && b <= 122) {
      inc = b - a === 1 ? inc + 1 : 1;
      dec = b - a === -1 ? dec + 1 : 1;
      if (inc >= minLen || dec >= minLen) return true;
    } else {
      inc = 1;
      dec = 1;
    }
  }
  return false;
}

function hasRepeatRun(s: string, minRun: number): boolean {
  let run = 1;
  for (let i = 1; i < s.length; i++) {
    run = s[i] === s[i - 1] ? run + 1 : 1;
    if (run >= minRun) return true;
  }
  return false;
}

function containsBirth(candidate: string, birthDate?: string): boolean {
  if (!candidate || !birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return false;
  const [yyyy, mm, dd] = birthDate.split('-');
  const yy = yyyy.slice(2);
  const pats = [dd + mm + yyyy, dd + mm + yy, yyyy + mm + dd, dd + mm, mm + dd, mm + yyyy, yyyy, dd + yy, yy + mm + dd];
  return pats.some((p) => p.length >= 4 && candidate.includes(p));
}

function containsCpf(candidate: string, cpf?: string): boolean {
  if (!candidate || !cpf) return false;
  const d = cpf.replace(/\D/g, '');
  if (d.length < 4) return false;
  for (let i = 0; i <= d.length - 4; i++) {
    if (candidate.includes(d.slice(i, i + 4))) return true;
  }
  return false;
}

export function evaluateInternetPassword(
  password: string,
  ctx?: { ownerName?: string; cpf?: string; birthDate?: string }
): PasswordCheckItem[] {
  const lower = password.toLowerCase();
  const weakWords = ['senha', 'password', 'qwerty', 'asdf', 'samsung', 'banco', 'wallet', 'admin'];
  const firstName = ctx?.ownerName?.trim().split(/\s+/)[0]?.toLowerCase() || '';
  const hasPersonal =
    containsBirth(password, ctx?.birthDate) ||
    containsCpf(password, ctx?.cpf) ||
    (firstName.length >= 3 && lower.includes(firstName));
  const hasWeak =
    hasRepeatRun(lower, 3) ||
    hasNumericSeq(password, 4) ||
    hasAlphaSeq(lower, 4) ||
    weakWords.some((w) => lower.includes(w));

  return [
    { id: 'len', label: 'Mínimo de 8 caracteres', ok: password.length >= 8 },
    { id: 'case', label: 'Letra maiúscula e minúscula', ok: /[A-Z]/.test(password) && /[a-z]/.test(password) },
    { id: 'numspec', label: 'Número e caractere especial (!@#$...)', ok: /\d/.test(password) && /[^A-Za-z0-9]/.test(password) },
    { id: 'seq', label: 'Sem sequências (1234, abcd) ou repetições', ok: password.length > 0 && !hasWeak },
    { id: 'personal', label: 'Sem data de nascimento, CPF ou nome', ok: password.length > 0 && !hasPersonal },
  ];
}

export function evaluateNumericPin(
  pin: string,
  length: 4 | 6,
  ctx?: { cpf?: string; birthDate?: string }
): PasswordCheckItem[] {
  const d = pin.replace(/\D/g, '');
  const distinct = new Set(d.split('')).size;
  const minDistinct = length === 6 ? 3 : 2;
  const hasPersonal = containsBirth(d, ctx?.birthDate) || containsCpf(d, ctx?.cpf);

  return [
    { id: 'len', label: `Exatamente ${length} dígitos numéricos`, ok: d.length === length },
    { id: 'seq', label: 'Sem sequências (123, 321, 789...)', ok: d.length > 0 && !hasNumericSeq(d, 3) },
    { id: 'rep', label: 'Sem dígitos repetidos fáceis (111, 000)', ok: d.length > 0 && !hasRepeatRun(d, 3) && distinct >= minDistinct },
    { id: 'personal', label: 'Sem data de nascimento ou trechos do CPF', ok: d.length > 0 && !hasPersonal },
  ];
}
