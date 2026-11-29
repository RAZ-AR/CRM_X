import assert from "node:assert/strict";
import test from "node:test";
import { isoDate, parseCSV, parsePayments, parseSheet, spreadsheetID } from "./payments";

const CSV = [
  '"Реестр оплат","","",""',
  '"Срок оплаты","Концепция","Наименование","Сумма, AMD","Кому","Статус","В расходах"',
  '"09.11.2026","WAFL","Аренда «Москва»","1 450 000","ООО ""Москва""","Оплачено",""',
  '"15.11.26","CAFE","Шоколад, карамель","386000,5","Поставщик","","нет"',
  '"","","","","","",""',
  '"","Общее","Интернет","","","","да"',
].join("\r\n");

test("CSV: кавычки, запятые и \"\" внутри поля, CRLF", () => {
  const rows = parseCSV(CSV);
  assert.equal(rows.length, 6);
  assert.equal(rows[2][4], 'ООО "Москва"');
  assert.equal(rows[3][2], "Шоколад, карамель");
});

test("оплаты: колонки по заголовкам, суммы, даты, отметка «оплачено»", () => {
  const items = parsePayments(CSV);
  assert.equal(items.length, 3); // пустая строка без наименования пропущена
  assert.deepEqual(
    items.map((x) => [x.due, x.title, x.amount, x.paid]),
    [
      ["2026-11-09", "Аренда «Москва»", 1450000, true],
      ["2026-11-15", "Шоколад, карамель", 386000.5, false],
      ["", "Интернет", null, true],
    ],
  );
  assert.equal(items[0].payee, 'ООО "Москва"');
});

test("нет строки с «Сумма» — пустой список, а не мусор", () => {
  assert.deepEqual(parsePayments("a,b\n1,2"), []);
});

test("даты и ссылки", () => {
  assert.equal(isoDate("1.2.2027"), "2027-02-01");
  assert.equal(isoDate("завтра"), "");
  assert.equal(spreadsheetID("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit#gid=0"), "1AbCdEfGhIjKlMnOpQrStUvWxYz");
  assert.equal(parseSheet({ url: "https://example.com/x" }).ok, false);
  assert.deepEqual(parseSheet({ url: "  " }), { ok: true, value: null });
});
