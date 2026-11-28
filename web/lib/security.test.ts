import assert from "node:assert/strict";
import test from "node:test";
import { isValidPassword, randomPassword } from "./pin";
import { isHashed, loginBlocked, loginFailed, verifyPassword } from "./auth";
import { mergeState } from "./publicUser";
import { seed } from "./seed";
import type { AppState, User } from "./types";

test("в seed нет паролей — репозиторий публичный", () => {
  assert.ok(seed.users.every((u) => u.password === ""));
});

test("пароль от 8 символов; сгенерированный проходит", () => {
  assert.equal(isValidPassword("1234"), false);
  assert.equal(isValidPassword("1234567"), false);
  assert.equal(isValidPassword("12345678"), true);
  const p = randomPassword();
  assert.equal(p.length, 10);
  assert.ok(isValidPassword(p));
});

test("лимит входа считается по логину, а не по IP", () => {
  const login = `brute-${Date.now()}`;
  for (let i = 0; i < 5; i++) loginFailed(login);
  assert.equal(loginBlocked(login), true);
});

test("сервер не принимает короткий пароль от Owner в обход браузера", () => {
  const owner = { ...seed.users.find((u) => u.role === "cpo")!, password: "x" } as User;
  const staff = seed.users.find((u) => u.role !== "cpo")!;
  const existing = { ...seed, users: seed.users.map((u) => (u.id === staff.id ? { ...u, password: "old-password" } : u)) } as AppState;
  const short = mergeState(existing, { ...existing, users: existing.users.map((u) => (u.id === staff.id ? { ...u, password: "1111" } : u)) }, owner);
  assert.equal(short.users.find((u) => u.id === staff.id)!.password, "old-password");
  const long = mergeState(existing, { ...existing, users: existing.users.map((u) => (u.id === staff.id ? { ...u, password: "long-enough-1" } : u)) }, owner);
  const saved = long.users.find((u) => u.id === staff.id)!.password;
  assert.ok(isHashed(saved) && verifyPassword("long-enough-1", saved));
});
