import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { SitePage } from "@/web/page";
import { one } from "@/lib/gtex-db";
import { ensureSeed } from "@/lib/gtex-seed";
import { loadPage } from "./page-data";
import { GET as getCatalog } from "./api/catalog";
import { POST as apply } from "./api/apply";
import { GET as getAdmin, POST as postAdmin } from "./api/admin";
import { login, logout } from "./api/session";

export { setAdminPassword } from "./identity";
export { dailyRetentionJob } from "@/lib/gtex-retention-job";
export { ensureSeed as initialize };

export async function handleRequest(request: Request, template: string, clientIp: string | undefined) {
  const pathname = new URL(request.url).pathname;
  const method = request.method === "HEAD" ? "GET" : request.method;

  if (pathname === "/healthz") {
    const headers = { "Cache-Control": "no-store" };
    if (method !== "GET") return new Response(null, { status: 405, headers: { ...headers, Allow: "GET, HEAD" } });
    try {
      if (!one("SELECT 1 FROM settings LIMIT 1")) throw new Error("Database is not initialized");
      return Response.json({ status: "ok" }, { headers });
    } catch {
      return Response.json({ status: "unavailable" }, { status: 503, headers });
    }
  }

  if (pathname.startsWith("/api/")) {
    if (method === "GET" && pathname === "/api/catalog") return getCatalog();
    if (method === "POST" && pathname === "/api/apply") return apply(request, clientIp);
    if (method === "GET" && pathname === "/api/admin") return getAdmin(request);
    if (method === "POST" && pathname === "/api/admin") return postAdmin(request);
    if (method === "POST" && pathname === "/api/auth/login") return login(request, clientIp);
    if (method === "POST" && pathname === "/api/auth/logout") return logout(request);
    return Response.json({ error: "მოთხოვნა ვერ მოიძებნა." }, { status: 404 });
  }
  if (method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });

  await ensureSeed();
  const page = await loadPage(request);
  const head = renderToStaticMarkup(
    <>
      <title>{page.title}</title>
      {page.description && <meta name="description" content={page.description} />}
      {page.private && <meta name="robots" content="noindex, nofollow" />}
    </>,
  );
  const state = JSON.stringify(page.view).replace(/</g, "\\u003c");
  const html = template
    .replace("<!--gtex-head-->", () => head)
    .replace("<!--gtex-page-->", () => renderToString(<SitePage view={page.view} />))
    .replace("<!--gtex-data-->", () => '<script type="application/json" id="gtex-page-data">' + state + '</script>');

  return new Response(html, {
    status: page.status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": page.private ? "private, no-store" : "no-store" },
  });
}
