// Isolated, synthetic test data only. Never connects to the real HR database.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const dataDir = await mkdtemp(join(tmpdir(), "gtex-smoke-"));
const email = "smoke-owner@example.test";
const password = "Synthetic-test-password-2026!";
const env = { ...process.env, HOST: "127.0.0.1", PUBLIC_ORIGIN: "", TRUSTED_PROXY_IPS: "",
  GTEX_DATA_DIR: dataDir, GTEX_OWNER_EMAIL: email, GTEX_OWNER_NAME: "Smoke Test",
  RESEND_API_KEY: "", EMAIL_FROM: "", GTEX_GUEST_TRACKING_ENABLED: "false", GTEX_RECRUITMENT_NOTIFICATIONS_ENABLED: "false", GTEX_ALLOW_REPEAT_TEST_APPLICATIONS: "false", GTEX_DISABLE_TEST_RATE_LIMITS: "false", GTEX_TEST_EMAIL: "", GTEX_TEST_PHONE: "", GOSMS_API_KEY: "", GMAIL_USER: "", GMAIL_PASS: "" };
const node = process.execPath;
const dev = process.argv.includes("--dev");
const guest = process.argv.includes("--guest");
const envFlag = "--env-file-if-exists=.env";
let child;
let logs = "";

async function freePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}

try {
  const port = await freePort();
  const base = "http://127.0.0.1:" + port;
  env.PORT = String(port);
  if(guest) Object.assign(env,{GTEX_ALLOW_REPEAT_TEST_APPLICATIONS:"true",GTEX_DISABLE_TEST_RATE_LIMITS:"true",GTEX_TEST_EMAIL:"guest@example.test",GTEX_TEST_PHONE:"+995599123456",GTEX_GUEST_TRACKING_ENABLED:"true",GTEX_RECRUITMENT_NOTIFICATIONS_ENABLED:"true",GTEX_TRACKING_ORIGIN:base,GTEX_VERIFICATION_SECRET:"a".repeat(64),GTEX_TEST_INBOX:join(dataDir,"inbox.jsonl"),GOSMS_API_KEY:"synthetic-test-key",GOSMS_SENDER:"TEST",GMAIL_USER:"sender@example.test",GMAIL_PASS:"synthetic-test-password"});
  execFileSync(node, [envFlag, "scripts/admin-password.mjs", email], {
    env, input: password + "\n", stdio: ["pipe", "pipe", "pipe"], timeout: 30000,
  });
  child = spawn(node, [envFlag, ...(guest ? ["--import","./tests/mock-notifications.mjs"] : []), "scripts/start.mjs", ...(dev ? ["--dev"] : [])], { env, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", chunk => { logs += chunk; });
  child.stderr.on("data", chunk => { logs += chunk; });
  let spawnError;
  child.on("error", error => { spawnError = error; });
  const request = (path, options = {}) => fetch(new URL(path, base), { ...options, signal: AbortSignal.timeout(5000) });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null || child.signalCode !== null) throw new Error("Server exited before readiness");
    try {
      const res = await request("/healthz");
      if (res.ok && (await res.json()).status === "ok") { ready = true; break; }
    } catch { /* server is still starting */ }
    await delay(200);
  }
  assert.ok(ready, "Server must become healthy");

  // Inspect the initial server response, without running client JavaScript.
  for (const path of ["/", "/vacancies", "/admin"]) {
    const res = await request(path);
    assert.equal(res.status, 200, path);
    const html = await res.text();
    const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
    const links = [...head.matchAll(/<link\b[^>]*>/gi)]
      .filter(([tag]) => /\brel=["']stylesheet["']/i.test(tag))
      .map(([tag]) => tag.match(/\bhref=["']([^"']+)["']/i)?.[1]).filter(Boolean);
    assert.ok(links.length, "Stylesheets must be in the initial head: " + path);
    assert.match(html, /id="root">(?!<\/div>)/, "Server-rendered content is required");
    for (const font of ["Regular", "Bold"]) {
      const href = "/fonts/NotoSansGeorgian-" + font + ".ttf";
      const preload = [...head.matchAll(/<link\b[^>]*>/gi)].some(([tag]) =>
        tag.includes(href) && /\brel=["']preload["']/i.test(tag) && /\bas=["']font["']/i.test(tag) && /\bcrossorigin\b/i.test(tag));
      assert.ok(preload, "Critical font must be preloaded: " + href);
      const response = await request(href);
      assert.equal(response.status, 200, href);
      assert.match(response.headers.get("content-type") ?? "", /font|octet-stream/i);
      await response.arrayBuffer();
    }
    const styles = [];
    for (const href of links) {
      const url = new URL(href, base);
      assert.equal(url.origin, base, "Stylesheet must be local");
      const css = await request(url, { headers: { Accept: "text/css" } });
      assert.equal(css.status, 200, href);
      assert.match(css.headers.get("content-type") ?? "", /text\/css/i);
      styles.push(await css.text());
    }
    assert.ok(styles.join("\n").includes("--g-red"), "GTEX styles must be available before hydration");
    assert.match(styles.join("\n"), /font-display\s*:\s*optional/, "Late font swaps must be disabled");
    if (path === "/admin") assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  }
  assert.equal((await request("/not-a-real-page")).status, 404);
  assert.equal((await request("/api/admin?view=overview")).status, 403);
  assert.equal((await request("/healthz", { method: "HEAD" })).status, 200);

  const login = await request("/api/auth/login", { method: "POST", redirect: "manual",
    headers: { Origin: base }, body: new URLSearchParams({ email, password }) });
  assert.equal(login.status, 303);
  assert.equal(login.headers.get("location"), "/admin");
  const setCookie = login.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  const cookie = setCookie.split(";")[0];
  const overview = await request("/api/admin?view=overview", { headers: { Cookie: cookie } });
  assert.equal(overview.status, 200);
  assert.match(overview.headers.get("cache-control") ?? "", /no-store/);
  await overview.text();
  const crossOrigin = await request("/api/auth/logout", { method: "POST",
    headers: { Cookie: cookie, Origin: "https://invalid.example" }, redirect: "manual" });
  assert.equal(crossOrigin.status, 403);
  const logout = await request("/api/auth/logout", { method: "POST",
    headers: { Cookie: cookie, Origin: base }, redirect: "manual" });
  assert.equal(logout.status, 303);
  assert.equal((await request("/api/admin?view=overview", { headers: { Cookie: cookie } })).status, 403);

  execFileSync(node, guest ? ["tests/guest-smoke.mjs",base,env.GTEX_TEST_INBOX,...(dev?["--repeat-test"]:[])] : ["tests/smoke-api.mjs", base], { env, stdio: "inherit", timeout: 30000 });
  console.log("PASS: " + (dev ? "development" : "production") + " SSR CSS, fonts, health, routes, admin access, session lifecycle and application smoke tests.");
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  if (child && child.pid && child.exitCode === null && child.signalCode === null) {
    const closed = new Promise(resolve => child.once("close", resolve));
    child.kill("SIGTERM");
    const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
    try { await closed; } finally { clearTimeout(timer); }
  }
  await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
