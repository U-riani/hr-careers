import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { SitePage } from "@/web/page";
import { candidateRegister, candidateLogin, candidateLogout, candidateUpdate, candidateReset, candidateChangePassword, getCandidate, candidateProfile } from "./candidate-accounts";
import { getCandidateNotificationInbox, updateNotificationPreferences, markCandidateNotifications } from "./candidate-notifications";
import { workspaceAction } from "./candidate-workspace";
import { CandidateContext } from "@/web/candidate-context";
import { candidateCVDownload, getAuthorizedCV, canPreviewCV, type CVScope } from "./candidate-cv";
import { CVPreviewPage } from "@/web/pages/cv-preview";
import { one, getSettings, getCatalog as publicCatalog, AppError } from "@/lib/gtex-db";
import { requestContactCode, exchangeGuestLink, recoverGuestLink, guestApplication, logoutGuest } from "./guest-tracking";
import { guestTrackingEnabled } from "./notifications";
import { GuestTrackingPage } from "@/web/pages/guest-tracking";
import { ensureSeed } from "@/lib/gtex-seed";
import { loadPage } from "./page-data";
import { GET as getCatalog } from "./api/catalog";
import { POST as apply } from "./api/apply";
import { GET as getAdmin, POST as postAdmin } from "./api/admin";
import { login, logout } from "./api/session";

export { setAdminPassword } from "./identity";
export { processInterviewReminders } from "./interview-notifications";
export { processRecruitmentNotifications } from "./recruitment-notifications";
export { processTrackingQueue } from "./tracking-notification-queue";
export { dailyRetentionJob } from "@/lib/gtex-retention-job";
export { ensureSeed as initialize };

export async function handleRequest(request: Request, template: string, clientIp: string | undefined) {
  const pathname = new URL(request.url).pathname;
  const method = request.method === "HEAD" ? "GET" : request.method;

  if ((pathname === "/robots.txt" || pathname === "/sitemap.xml") && method === "GET") {
    let origin="";
    try { const u=new URL(process.env.PUBLIC_ORIGIN||""); if(u.protocol==="https:"&&u.href===u.origin+"/")origin=u.origin; } catch {}
    if(pathname==="/robots.txt")return new Response(origin?"User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /profile\nDisallow: /track\nDisallow: /cv-preview\nDisallow: /application-success\nDisallow: /login\nDisallow: /register\nDisallow: /forgot-password\nSitemap: "+origin+"/sitemap.xml\n":"User-agent: *\nDisallow: /\n",{headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}});
    if(!origin)return new Response(null,{status:404});
    const escapeXML=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
    const paths=["/","/vacancies","/privacy",...publicCatalog().vacancies.map(v=>"/vacancies/"+encodeURIComponent(v.slug))];
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(p=>"<url><loc>"+escapeXML(origin+p)+"</loc></url>").join("")+"</urlset>",{headers:{"Content-Type":"application/xml; charset=utf-8","Cache-Control":"no-store"}});
  }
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

  if (pathname === "/cv-preview" && method === "GET") {
    const params=new URL(request.url).searchParams;
    const rawScope=params.get("scope");
    const scope:CVScope=rawScope==="guest"?"guest":rawScope==="profile"?"profile":"candidate";
    const reference=params.get("ref")||"";
    let name="",previewable=false,status=200,error:string|undefined;
    try {
      if(rawScope!=="guest"&&rawScope!=="candidate"&&rawScope!=="profile")throw new AppError(404,"ფაილი ვერ მოიძებნა.");
      const file=getAuthorizedCV(request,scope);
      name=file.original_name;
      previewable=canPreviewCV(file);
    }catch(e){
      status=e instanceof AppError?e.status:500;
      error=e instanceof AppError?e.message:"დაფიქსირდა შეცდომა. სცადეთ მოგვიანებით.";
    }
    const account=getCandidate(request);
    const html=template.replace("<!--gtex-head-->",()=>'<title>CV | GTEX</title><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="no-referrer">')
      .replace("<!--gtex-page-->",()=>renderToStaticMarkup(<CandidateContext.Provider value={account?candidateProfile(account):null}><CVPreviewPage name={name} reference={reference} scope={scope} email={getSettings().recruitment_email} previewable={previewable} error={error}/></CandidateContext.Provider>))
      .replace("<!--gtex-data-->","");
    return new Response(html,{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}});
  }
  if (pathname === "/track" && method === "GET") {
    const params=new URL(request.url).searchParams;
    const enabled=guestTrackingEnabled();
    const token=enabled?(params.get("token")||"").slice(0,43):"";
    const html=template.replace("<!--gtex-head-->",()=>'<title>ჩემი განაცხადი | GTEX</title><meta name="robots" content="noindex, nofollow"><meta name="referrer" content="strict-origin">')
      .replace("<!--gtex-page-->",()=>renderToStaticMarkup(<CandidateContext.Provider value={(()=>{const a=getCandidate(request);return a?candidateProfile(a):null;})()}>{enabled?<GuestTrackingPage token={token} invalid={params.has("invalid")} requested={params.has("requested")} recovery={params.get("recovery")||""} application={token?null:guestApplication(request)} email={getSettings().recruitment_email}/>:<main className="container centered-page"><h1>სერვისი ჯერ მიუწვდომელია</h1><a href="/">მთავარი</a></main>}</CandidateContext.Provider>))
      .replace("<!--gtex-data-->","");
    return new Response(html,{status:enabled?200:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","Referrer-Policy":"strict-origin","X-Robots-Tag":"noindex, nofollow"}});
  }
  if (pathname.startsWith("/api/")) {
    if(method==="GET" && pathname==="/api/guest/cv")return candidateCVDownload(request,"guest");
    if(method==="GET" && pathname==="/api/profile/cv")return candidateCVDownload(request,"profile");
    if(method==="GET" && pathname==="/api/candidate/cv")return candidateCVDownload(request,"candidate");
    if(method==="POST" && pathname==="/api/candidate/register-code")return requestContactCode(request,clientIp,"candidate-register");
    if(method==="POST" && pathname==="/api/candidate/reset-code")return requestContactCode(request,clientIp,"candidate-reset");
    if(method==="POST" && pathname==="/api/candidate/register")return candidateRegister(request,clientIp);
    if(method==="POST" && pathname==="/api/candidate/login")return candidateLogin(request,clientIp);
    if(method==="POST" && pathname==="/api/candidate/logout")return candidateLogout(request);
    if(method==="POST" && pathname.startsWith("/api/candidate/workspace/"))return workspaceAction(request,pathname.slice("/api/candidate/workspace/".length));
    if(method==="GET" && pathname==="/api/candidate/notifications")return getCandidateNotificationInbox(request);
    if(method==="POST" && pathname==="/api/candidate/notification-preferences")return updateNotificationPreferences(request);
    if(method==="POST" && pathname==="/api/candidate/notifications/read")return markCandidateNotifications(request);
    if(method==="POST" && pathname==="/api/candidate/profile")return candidateUpdate(request);
    if(method==="POST" && pathname==="/api/candidate/change-password")return candidateChangePassword(request,clientIp);
    if(method==="POST" && pathname==="/api/candidate/reset")return candidateReset(request,clientIp);
    if (method === "POST" && pathname === "/api/guest/code") return requestContactCode(request,clientIp);
    if (method === "POST" && pathname === "/api/guest/access") return exchangeGuestLink(request,clientIp);
    if (method === "POST" && pathname === "/api/guest/recover") return recoverGuestLink(request,clientIp);
    if (method === "POST" && pathname === "/api/guest/logout") return logoutGuest(request);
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
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": page.private ? "private, no-store" : "no-store", ...(page.private?{"X-Robots-Tag":"noindex, nofollow"}:{}) },
  });
}
