import { getCandidate, candidateProfile, candidateApplications } from "./candidate-accounts";
import { workspace } from "./candidate-workspace";
import { candidateNotifications } from "./candidate-notifications";
import { getAdmin } from "@/lib/gtex-auth";
import { guestTrackingEnabled, channelReady } from "./notifications";
import { overview } from "@/lib/gtex-admin-data";
import { getCatalog, getSettings, one } from "@/lib/gtex-db";
import { dailyRetentionJob } from "@/lib/gtex-retention-job";
import type { SearchFilters } from "@/lib/gtex-model";
import type { PageView } from "@/web/page-types";

const siteTitle = "GTEX კარიერა — იპოვე სამსახური შენთან ახლოს";
const siteDescription = "GTEX-ის აქტიური ვაკანსიები: აირჩიე ქალაქი, სასურველი ლოკაცია და შეავსე მარტივი განაცხადი.";

type Page = {
  status: number;
  title: string;
  description?: string;
  private?: boolean;
  view: PageView;
};

const filterKeys = ["city", "location", "brand", "branch", "category", "employment", "schedule", "contract", "keyword", "sort"] as const;

export async function loadPage(request: Request): Promise<Page> {
  const account=getCandidate(request);
  const page=await loadPageContent(request,account);
  if(account&&page.view.kind!=="admin"&&page.view.kind!=="login"){page.view.candidate=candidateProfile(account);page.private=true;}
  return page;
}

async function loadPageContent(request: Request,account:ReturnType<typeof getCandidate>): Promise<Page> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const settings = getSettings();
  const email = settings.recruitment_email;

  const param = (name: string) => {
    const values = url.searchParams.getAll(name);
    return values.length === 1 ? values[0] : "";
  };
  const notFound: Page = { status: 404, title: "გვერდი ვერ მოიძებნა | GTEX", view: { kind: "not-found", email } };

  if(pathname==="/profile"||pathname==="/profile/applications"||pathname==="/profile/notifications"||pathname==="/profile/preferences"||pathname==="/profile/cv"||pathname==="/profile/saved"||pathname==="/profile/details"||pathname==="/login"||pathname==="/register"||pathname==="/forgot-password"){
    if(account&&pathname!=="/forgot-password")return {status:200,title:"ჩემი პროფილი | GTEX",private:true,view:{kind:"candidate-profile",email,privacyEmail:settings.privacy_email||email,profile:candidateProfile(account),applications:candidateApplications(account.id),inbox:candidateNotifications(account.id),workspace:workspace(account.id),selectedReference:param("ref"),initialTab:pathname==="/profile/applications"?"applications":pathname==="/profile/notifications"?"notifications":pathname==="/profile/preferences"?"preferences":pathname==="/profile/cv"?"cv":pathname==="/profile/saved"?"saved":pathname==="/profile/details"?"profile":"overview",saved:param("saved")==="1"}};
    const mode=pathname==="/register"?"register":pathname==="/forgot-password"?"reset":"login";
    return {status:200,title:"კანდიდატის სივრცე | GTEX",private:true,view:{kind:"candidate-auth",mode,email,consentVersion:settings.privacy_version,emailReady:channelReady("email")}};
  }
  if (pathname === "/" || pathname === "/vacancies") {
    const initial: SearchFilters = {};
    for (const key of filterKeys) initial[key] = param(key);
    return {
      status: 200,
      title: pathname === "/" ? siteTitle : "ვაკანსიები | GTEX კარიერა",
      description: siteDescription,
      view: { kind: pathname === "/" ? "home" : "directory", catalog: getCatalog(), initial, email },
    };
  }

  const job = /^\/(vacancies|apply)\/([^/]+)$/.exec(pathname);
  if (job) {
    let slug: string;
    try { slug = decodeURIComponent(job[2]); } catch { return notFound; }

    const catalog = getCatalog();
    const vacancy = catalog.vacancies.find(record => record.slug === slug);
    if (!vacancy) return notFound;
    const apply = job[1] === "apply";
    return {
      status: 200,
      title: (apply ? "განაცხადის შევსება" : vacancy.title) + " | GTEX კარიერა",
      description: vacancy.summary,
      view: {
        kind: apply ? "apply" : "vacancy", catalog, vacancy, city: param("city"), location: param("location"), email,
        settings: { profile_cv_version:account?workspace(account.id).cv?.version_id||"":"",profile_cv_name:account?workspace(account.id).cv?.original_name||"":"",vacancy_saved:account&&workspace(account.id).saved.some(x=>x.id===vacancy.id)?"1":"0",privacy_version: settings.privacy_version, retention_days: settings.retention_days, guest_tracking:guestTrackingEnabled()?"1":"0", sms_ready:channelReady("sms")?"1":"0", email_ready:channelReady("email")?"1":"0" },
      },
    };
  }

  if (pathname === "/privacy") {
    return {
      status: 200, title: "პერსონალური მონაცემების დაცვა | GTEX",
      view: { kind: "privacy", settings: {
        company_name: settings.company_name,
        privacy_email: settings.privacy_email,
        recruitment_email: email,
        retention_days: settings.retention_days,
        privacy_version: settings.privacy_version,
      } },
    };
  }

  if (pathname === "/application-success") {
    const ref = param("ref");
    const valid = /^GTX-[A-F0-9]{10}$/.test(ref) && one("SELECT 1 FROM applications WHERE reference=?", ref);
    return {
      status: 200, title: "განაცხადი მიღებულია | GTEX", private: true,
      view: { kind: "receipt", ref: valid ? ref : "", email, tracking:guestTrackingEnabled(), notificationFailed:param("notification")==="failed" },
    };
  }

  if (pathname === "/admin") {
    const actor = getAdmin(request);
    const title = "HR სივრცე | GTEX";
    if (actor) {
      if (actor.role === "super") {
        try { dailyRetentionJob(); }
        catch { console.error("GTEX retention maintenance paused"); }
      }
      return { status: 200, title, private: true, view: { kind: "admin", initial: await overview(actor) } };
    }

    const messages: Record<string, string> = {
      invalid: "ელფოსტა ან პაროლი არასწორია.",
      limited: "ძალიან ბევრი მცდელობაა. გთხოვთ, მოგვიანებით სცადოთ.",
    };
    return {
      status: 200, title, private: true,
      view: { kind: "login", email, error: Object.hasOwn(messages, param("login")) ? messages[param("login")] : "" },
    };
  }

  return notFound;
}
