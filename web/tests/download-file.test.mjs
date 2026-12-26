import test from "node:test";
import assert from "node:assert/strict";
import { API_BASE_URL, downloadFile } from "../lib/api.ts";

test("download waits for an authenticated file and revokes the object URL", async (t) => {
  const path = "/api/bids/example/proposal/preview/";
  const anchor = { click: t.mock.fn() };
  const file = new Blob(["%PDF-test"], { type: "application/pdf" });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => "demo" } });
  globalThis.document = { createElement: () => anchor };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, API_BASE_URL + path);
    assert.equal(init.headers.Authorization, "Token demo");
    return new Response(file);
  });
  const create = t.mock.method(URL, "createObjectURL", () => "blob:example");
  const revoke = t.mock.method(URL, "revokeObjectURL", () => {});
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await downloadFile(path, "제안서.pdf");
  assert.equal(create.mock.calls[0].arguments[0].size, file.size);
  assert.equal(anchor.click.mock.callCount(), 1);
  assert.equal(anchor.download, "제안서.pdf");
  assert.equal(anchor.href, "blob:example");
  assert.equal(revoke.mock.callCount(), 0);
  t.mock.timers.tick(3000);
  assert.equal(revoke.mock.calls[0].arguments[0], anchor.href);
});

test("download rejects external paths, expired sessions, error payloads and empty files", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => new Response(null));
  const path = "/api/bids/example/proposal/preview/";
  const download = () => downloadFile(path, "제안서.pdf");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => null } });
  await assert.rejects(downloadFile("https://example.test/api/file", "file"), /주소/);
  await assert.rejects(download(), /로그인/);
  assert.equal(request.mock.callCount(), 0);
  localStorage.getItem = () => "demo";
  await assert.rejects(download(), /비어/);
  request.mock.mockImplementation(async () => new Response("login", { headers: { "Content-Type": "text/html" } }));
  await assert.rejects(download(), /로그인/);
  request.mock.mockImplementation(async () => Response.json({ error: "제출 전 확인 필요" }, { status: 409 }));
  await assert.rejects(download(), /제출 전 확인 필요/);
  request.mock.mockImplementation(async () => { throw new TypeError("network error"); });
  await assert.rejects(download(), /연결/);
});
