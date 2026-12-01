export const MIN_PC_BUDGET = 1;
export const MAX_PC_BUDGET = 10_000_000_000;

export const validPcBudget = budget =>
  Number.isSafeInteger(budget) && budget >= MIN_PC_BUDGET && budget <= MAX_PC_BUDGET;

export function parsePcBudget(input) {
  const text = input.trim();
  const unitPattern = /(?:^|[^\w.,])([0-9]+(?:[.,][0-9]+)?)\s*(ty|ti|trieu|tr|nghin|ngan|k)\b(?:\s*(?:va\s*)?(\d+(?:[.,]\d+)?)\s*trieu\b)?/g;
  const units = [...text.matchAll(unitPattern)].find(match => {
    if (match[2] !== 'k' || !['2', '4', '8'].includes(match[1])) return true;
    const prefix = text.slice(0, match.index + 1);
    return /\b(?:ngan sach|gia|toi da|tam|duoi)(?:\s+(?:la|khoang|tam))*[ :=]*$/.test(prefix);
  });
  if (units) {
    const number = value => Number(value.replace(',', '.'));
    const scale = { ty: 1e9, ti: 1e9, trieu: 1e6, tr: 1e6, nghin: 1e3, ngan: 1e3, k: 1e3 };
    const billions = scale[units[2]] === 1e9;
    return Math.round(number(units[1]) * scale[units[2]] + (billions && units[3] ? number(units[3]) * 1e6 : 0));
  }
  const cash = String.raw`(\d{1,3}(?:[., ]\d{3})+|\d+)`;
  const context = new RegExp(String.raw`\b(?:ngan sach|toi da|gia|duoi|tam)\s*[:=]?\s*(?:(?:la|khoang|tam)\s+)*${cash}(?![\w.,])`);
  const exact = new RegExp(String.raw`^${cash}$`);
  const currency = new RegExp(String.raw`\b${cash}\s*(?:vnd|dong|d)\b`);
  const amount = (text.match(exact) ?? text.match(currency) ?? text.match(context))?.[1];
  return amount === undefined ? undefined : Number(amount.replace(/[., ]/g, ''));
}
