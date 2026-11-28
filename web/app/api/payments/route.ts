import { NextResponse } from "next/server";
import { sessionUser } from "@/lib/session";
import { loadSharedState } from "@/lib/blobState";
import { canSeeFinance } from "@/lib/finance";
import { fetchPayments, PaymentsError, type PaymentItem } from "@/lib/payments";

export const dynamic = "force-dynamic";

// Google отвечает за 1–3 с; телефон и Mac опрашивают раз в несколько минут — короткий кэш на инстанс.
const CACHE_MS = 60_000;
let cache: { key: string; at: number; items: PaymentItem[] } | null = null;

/** Оплаты из Google-таблицы, ссылка на которую сохранена в CRM X. Видят Owner и люди с доступом к деньгам. */
export async function GET(req: Request) {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ ok: false, auth: true }, { status: 401 });
  if (!canSeeFinance(user)) return NextResponse.json({ ok: false, error: "Нет доступа" }, { status: 403 });
  const { state } = await loadSharedState();
  const sheet = state.paymentsSheet;
  if (!sheet) return NextResponse.json({ ok: true, connected: false, sheet: "", error: "", items: [] });
  const key = `${sheet.url}|${sheet.name ?? ""}`;
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  try {
    if (fresh || !cache || cache.key !== key || Date.now() - cache.at > CACHE_MS) {
      cache = { key, at: Date.now(), items: await fetchPayments(sheet) };
    }
    return NextResponse.json({ ok: true, connected: true, sheet: sheet.url, error: "", items: cache.items });
  } catch (e) {
    const error = e instanceof PaymentsError ? e.message : "не удалось прочитать таблицу";
    if (!(e instanceof PaymentsError)) console.error("payments", e);
    return NextResponse.json({ ok: true, connected: true, sheet: sheet.url, error, items: [] });
  }
}
