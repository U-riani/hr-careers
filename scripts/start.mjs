import { createReadStream, existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { isIP } from "node:net";
import { extname, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { loadBuilt } from "./load-built.mjs";

process.umask(0o077);
process.chdir(fileURLToPath(new URL("../", import.meta.url)));

const dev = process.argv.includes("--dev");
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be between 1 and 65535.");

const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
if (dev && !["localhost","127.0.0.1","::1"].includes(host)) throw new Error("Development server must bind to loopback.");
const publicUrl = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN) : null;
if (publicUrl && (publicUrl.href !== publicUrl.origin + "/" ||
    (publicUrl.protocol !== "https:" && !(publicUrl.protocol === "http:" && loopbackHosts.has(publicUrl.hostname))))) {
  throw new Error("PUBLIC_ORIGIN must be an HTTPS origin, or a loopback HTTP origin for local testing.");
}

if (!dev && !["localhost","127.0.0.1","::1"].includes(host) && publicUrl?.protocol !== "https:") throw new Error("A public HTTPS origin is required for non-loopback production binding.");
const trustedProxies = new Set((process.env.TRUSTED_PROXY_IPS || "").split(",").map(ip => ip.trim()).filter(Boolean));
for (const ip of trustedProxies) {
  if (!isIP(ip)) throw new Error("TRUSTED_PROXY_IPS must contain valid IP addresses.");
}
function clientIp(request) {
  const peer = request.socket.remoteAddress?.replace(/^::ffff:/, "");
  if (!trustedProxies.has(peer)) return peer;

  const forwarded = request.headers["x-forwarded-for"];
  const last = typeof forwarded === "string" ? forwarded.split(",").at(-1).trim() : "";
  return isIP(last) ? last : peer;
}

const vite = dev ? await import("vite").then(({ createServer }) => createServer({
  appType: "custom",
  server: { middlewareMode: true, fs: { deny: [
    "**/.env*", "**/.git/**", "**/{server,db,scripts,data}/**", "**/*.sqlite*", "**/lib/gtex-auth.ts",
  ] } },
})) : null;
const publicRoot = resolve("dist/client");
const template = await readFile(vite ? "index.html" : resolve(publicRoot, "index.html"), "utf8");
const built = vite ? null : await loadBuilt();
const load = () => vite ? vite.ssrLoadModule("/server/application.tsx") : Promise.resolve(built);
await (await load()).initialize();

const types = new Map(Object.entries({
  ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".webp": "image/webp", ".png": "image/png", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8",
}));
const policy = [
  "default-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
  "base-uri 'none'", "object-src 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

function errorResponse(status, message) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function readBody(request, limit) {
  if (Number(request.headers["content-length"] || 0) > limit) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

async function send(request, outgoing, response) {
  outgoing.statusCode = response.status;
  for (const [name, value] of response.headers) {
    if (name !== "set-cookie") outgoing.setHeader(name, value);
  }
  const cookies = response.headers.getSetCookie();
  if (cookies.length) outgoing.setHeader("Set-Cookie", cookies);
  if (request.method === "HEAD" || !response.body) {
    await response.body?.cancel();
    outgoing.end();
    return;
  }
  await pipeline(Readable.fromWeb(response.body), outgoing);
}

async function dispatch(request, outgoing) {
  try {
    const raw = request.url || "/";
    if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
      return await send(request, outgoing, errorResponse(400, "არასწორი მოთხოვნა."));
    }
    const incoming = new URL("http://" + (request.headers.host || "localhost:" + port));
    if (!publicUrl && !loopbackHosts.has(incoming.hostname)) {
      return await send(request, outgoing, errorResponse(400, "არასწორი მისამართი."));
    }
    const url = new URL(raw, publicUrl?.origin || incoming.origin);
    outgoing.setHeader("X-Content-Type-Options", "nosniff");
    outgoing.setHeader("Referrer-Policy", "same-origin");
    outgoing.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (!dev && publicUrl?.protocol === "https:") outgoing.setHeader("Strict-Transport-Security", "max-age=31536000");
    if (!vite) outgoing.setHeader("Content-Security-Policy", policy);

    if (!vite && (request.method === "GET" || request.method === "HEAD") &&
        /^(?:\/(?:assets|brands|fonts)\/[A-Za-z0-9._/-]+|\/(?:gtex-logo\.png|gtex-icon\.svg|favicon\.svg))$/.test(url.pathname)) {
      const file = resolve(publicRoot, "." + url.pathname);
      const type = types.get(extname(file));
      if (type && file.startsWith(publicRoot + sep) && existsSync(file) && statSync(file).isFile()) {
        outgoing.setHeader("Content-Type", type);
        outgoing.setHeader("Content-Length", statSync(file).size);
        outgoing.setHeader("Cache-Control", url.pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=3600");
        if (request.method === "HEAD") outgoing.end();
        else await pipeline(createReadStream(file), outgoing);
        return;
      }
    }

    const incomingHeaders = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (value !== undefined) incomingHeaders.set(name, Array.isArray(value) ? value.join(", ") : value);
    }

    let body;
    if (request.method === "POST") {
      const limit = (url.pathname === "/api/apply" || url.pathname === "/api/candidate/workspace/cv") ? 5 * 1024 * 1024 + 100_000 :
        url.pathname === "/api/admin" ? 300_000 : 8_000;
      body = await readBody(request, limit);
      if (!body) {
        outgoing.setHeader("Connection", "close");
        request.resume();
        return await send(request, outgoing, errorResponse(413, "მოთხოვნა ზედმეტად დიდია."));
      }
    } else if (!["GET", "HEAD"].includes(request.method)) {
      outgoing.setHeader("Allow", "GET, HEAD, POST");
      return await send(request, outgoing, errorResponse(405, "მოთხოვნის ტიპი დაუშვებელია."));
    }

    const webRequest = new Request(url, { method: request.method, headers: incomingHeaders, body });
    const app = await load();
    const html = vite && !url.pathname.startsWith("/api/") ? await vite.transformIndexHtml(raw, template) : template;
    await send(request, outgoing, await app.handleRequest(webRequest, html, clientIp(request)));
  } catch (error) {
    if (outgoing.destroyed) return;
    console.error("GTEX request failed", dev ? error : error.name);
    if (outgoing.headersSent) outgoing.destroy();
    else await send(request, outgoing, errorResponse(500, "დაფიქსირდა შეცდომა. გთხოვთ, სცადოთ ხელახლა."));
  }
}

const server = createServer({ requestTimeout: 30_000, headersTimeout: 15_000 }, (request, outgoing) => {
  if (vite) vite.middlewares(request, outgoing, () => { void dispatch(request, outgoing); });
  else void dispatch(request, outgoing);
});

async function maintain() {
  try { (await load()).dailyRetentionJob(); }
  catch { console.error("GTEX retention maintenance paused"); }
}
const maintenance = setInterval(maintain, 60 * 60 * 1000);
maintenance.unref();
let queueBusy=false;
async function processNotifications(){
  if(queueBusy)return;
  queueBusy=true;
  try{const app=await load();app.processInterviewReminders();const results=await Promise.allSettled([app.processTrackingQueue(),app.processRecruitmentNotifications()]);if(results.some(r=>r.status==="rejected"))console.error("GTEX notification queue maintenance paused");}
  catch{console.error("GTEX notification queue maintenance paused");}
  finally{queueBusy=false;}
}
const notificationTimer=setInterval(processNotifications,30_000);
notificationTimer.unref();
server.listen(port, host, () => {
  console.log("GTEX Careers listening on " + (publicUrl?.origin || "http://" + host + ":" + port));
  void maintain();
  void processNotifications();
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => {
    clearInterval(notificationTimer);
    clearInterval(maintenance);
    server.close();
    void vite?.close();
  });
}
