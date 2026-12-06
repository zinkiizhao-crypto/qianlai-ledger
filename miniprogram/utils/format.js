function formatYuan(cents, withSymbol = true) {
  const num = (Number(cents || 0) / 100).toFixed(2);
  const parts = num.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const formatted = parts.join('.');
  return withSymbol ? `¥${formatted}` : formatted;
}

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split('-');
  return `${y}年${Number(m)}月`;
}

function parseQuickInput(raw, categories) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  const tokens = trimmed.split(/\s+/);
  const first = tokens[0];
  const isExplicitIncome = first.startsWith('+');
  const numStr = first.replace(/^[+¥￥]/, '');
  const amount = Number(numStr);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const amountCents = Math.round(amount * 100);
  const rest = tokens.slice(1);
  let type = isExplicitIncome ? 'income' : 'expense';
  const incomeCats = categories.filter((c) => c.type === 'income');
  const expenseCats = categories.filter((c) => c.type === 'expense');

  let matchedCat;
  let noteTokens = rest;

  if (rest.length > 0) {
    const kw = rest[0].toLowerCase();
    const pool = isExplicitIncome ? incomeCats : [...expenseCats, ...incomeCats];
    matchedCat = pool.find(
      (c) => c.name.toLowerCase().includes(kw) || kw.includes(c.name.toLowerCase())
    );
    if (matchedCat) {
      type = matchedCat.type;
      noteTokens = rest.slice(1);
    }
  }

  if (!matchedCat) {
    const fallbackPool = type === 'income' ? incomeCats : expenseCats;
    matchedCat =
      fallbackPool.find((c) => c.name === '餐饮美食') ||
      fallbackPool.find((c) => c.name === '其他支出') ||
      fallbackPool[0];
  }
  if (!matchedCat) return null;

  return {
    type,
    amountCents,
    category: matchedCat,
    note: noteTokens.join(' ').slice(0, 200),
  };
}

module.exports = {
  formatYuan,
  currentMonth,
  todayIso,
  shiftMonth,
  formatMonthLabel,
  parseQuickInput,
};
