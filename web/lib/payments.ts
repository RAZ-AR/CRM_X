/**
 * Предстоящие оплаты из Google Sheets (таблица, открытая «всем по ссылке»; ключи Google не нужны).
 * Читается лист по имени (по умолчанию «Предстоящие оплаты») через gviz CSV, колонки ищутся по заголовкам.
 * Тот же разбор, что в Quicky для Mac (mac/Sources/CRMXBar/Payments.swift).
 */

export type PaymentItem = {
  due: string; // YYYY-MM-DD или ""
  project: string;
  title: string;
  amount: number | null;
  category: string;
  payee: string;
  status: string;
  priority: string;
  comment: string;
  paid: boolean;
};

export type PaymentsSheet = { url: string; name?: string };

export const DEFAULT_SHEET_NAME = "Предстоящие оплаты";

export function spreadsheetID(url: string): string | null {
  return /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(url)?.[1] ?? null;
}

/** Ссылка из поля ввода → настройка; пусто — отключить. */
export function parseSheet(raw: { url?: unknown; name?: unknown } | null): { ok: true; value: PaymentsSheet | null } | { ok: false; error: string } {
  const url = String(raw?.url ?? "").trim();
  if (!url) return { ok: true, value: null };
  if (!spreadsheetID(url)) return { ok: false, error: "Это не ссылка на Google-таблицу" };
  const name = String(raw?.name ?? "").trim().slice(0, 100);
  return { ok: true, value: name ? { url, name } : { url } };
}

export function parseCSV(s: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (ch !== "\r") field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** «09.11.2026» → «2026-11-09». */
export function isoDate(s: string): string {
  const p = s.split(".");
  if (p.length !== 3) return "";
  const [d, m, y] = p.map((x) => Number(x));
  if (![d, m, y].every(Number.isInteger)) return "";
  return `${String(y < 100 ? 2000 + y : y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Разбор CSV и поиск колонок по заголовкам («Срок оплаты», «Сумма, AMD», «Статус»…). */
export function parsePayments(csv: string): PaymentItem[] {
  const rows = parseCSV(csv);
  const h = rows.findIndex((r) => r.some((c) => c.toLowerCase().includes("сумма")));
  if (h < 0) return [];
  const head = rows[h].map((c) => c.toLowerCase());
  const col = (...keys: string[]) => {
    const i = head.findIndex((c) => keys.some((k) => c.includes(k)));
    return i < 0 ? null : i;
  };
  const iDue = col("срок"), iProj = col("концеп", "проект"), iTitle = col("наимен"), iSum = col("сумма"),
    iWhat = col("на что"), iTo = col("кому"), iStatus = col("статус"), iPrio = col("приоритет"),
    iNote = col("коммент"), iDone = col("в расходах");
  const v = (r: string[], i: number | null) => (i === null || i >= r.length ? "" : r[i].trim());
  const out: PaymentItem[] = [];
  for (const r of rows.slice(h + 1)) {
    const title = v(r, iTitle);
    if (!title) continue;
    const status = v(r, iStatus);
    const digits = v(r, iSum).replace(/[  ]/g, "").replace(",", ".");
    const amount = digits === "" ? NaN : Number(digits);
    out.push({
      due: isoDate(v(r, iDue)), project: v(r, iProj), title, amount: Number.isFinite(amount) ? amount : null,
      category: v(r, iWhat), payee: v(r, iTo), status, priority: v(r, iPrio), comment: v(r, iNote),
      paid: status.toLowerCase().includes("оплачен") || v(r, iDone).toLowerCase().startsWith("да"),
    });
  }
  return out;
}

export class PaymentsError extends Error {}

export async function fetchPayments(sheet: PaymentsSheet): Promise<PaymentItem[]> {
  const id = spreadsheetID(sheet.url);
  if (!id) throw new PaymentsError("таблица не подключена");
  const q = new URLSearchParams({ tqx: "out:csv", sheet: sheet.name || DEFAULT_SHEET_NAME });
  let res: Response;
  try {
    res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?${q}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new PaymentsError("Google не ответил — попробуйте позже");
  }
  const text = await res.text();
  if (res.status !== 200 || text.trimStart().startsWith("<")) {
    throw new PaymentsError(`таблица недоступна (HTTP ${res.status}) — откройте доступ «Все, у кого есть ссылка: читатель»`);
  }
  return parsePayments(text);
}
