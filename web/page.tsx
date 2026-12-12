import { LockKeyhole, ShieldCheck } from "lucide-react";
import { AdminApp } from "@/components/gtex/admin-app";
import { About, Discovery, Hero } from "@/components/gtex/discovery";
import { PublicFrame } from "@/components/gtex/public-shell";
import { ApplyPage } from "./pages/apply";
import { ApplicationSuccessPage } from "./pages/application-success";
import { PrivacyPage } from "./pages/privacy";
import { VacancyPage } from "./pages/vacancy";
import { CandidateContext } from "./candidate-context";
import { CandidateAuth, CandidateProfilePage } from "./pages/candidate";
import type { PageView } from "./page-types";

function LoginPage({ email, error }: { email: string; error: string }) {
  return (
    <PublicFrame email={email}>
      <div className="container success-page">
        <div className="success-card">
          <div className="empty-icon"><LockKeyhole size={34} /></div>
          <h1>HR სამუშაო სივრცე</h1>
          <p>შედით GTEX-ის სამუშაო ანგარიშით.</p>
          <form action="/api/auth/login" method="post" className="stack login-form">
            <label className="field">
              <span>სამუშაო ელფოსტა</span>
              <input name="email" type="email" autoComplete="username" maxLength={200} required />
            </label>
            <label className="field">
              <span>პაროლი</span>
              <input name="password" type="password" autoComplete="current-password" maxLength={256} required />
            </label>
            {error && <div className="error-alert" role="alert">{error}</div>}
            <button className="button primary" type="submit">შესვლა</button>
          </form>
          <a className="button text-button" href="/">ვაკანსიების გვერდზე დაბრუნება</a>
          <div className="info-banner"><ShieldCheck size={20} />კანდიდატების მონაცემებზე წვდომა მხოლოდ უფლებამოსილ გუნდს აქვს.</div>
        </div>
      </div>
    </PublicFrame>
  );
}

export function SitePage({ view }: { view: PageView }) {
  return <CandidateContext.Provider value={view.candidate??null}><PageContent view={view}/></CandidateContext.Provider>;
}
function PageContent({view}:{view:PageView}) {
  switch (view.kind) {
    case "candidate-auth": return <CandidateAuth {...view}/>;
    case "candidate-profile": return <CandidateProfilePage {...view}/>;
    case "home":
      return (
        <PublicFrame active="home" email={view.email}>
          <Hero />
          <Discovery catalog={view.catalog} initial={view.initial} home />
          <About catalog={view.catalog} />
        </PublicFrame>
      );
    case "directory":
      return (
        <PublicFrame active="vacancies" email={view.email}>
          <section className="page-intro">
            <div className="container">
              <span className="eyebrow-mini red-text">იპოვე შენი შესაძლებლობა</span>
              <h1>ვაკანსიები შენთან ახლოს</h1>
              <p>აირჩიე ქალაქი და სასურველი სამუშაო ლოკაცია.</p>
            </div>
          </section>
          <Discovery catalog={view.catalog} initial={view.initial} />
        </PublicFrame>
      );
    case "vacancy": return <VacancyPage {...view} />;
    case "apply": return <ApplyPage {...view} />;
    case "receipt": return <ApplicationSuccessPage ref={view.ref} email={view.email} tracking={view.tracking} notificationFailed={view.notificationFailed} />;
    case "privacy": return <PrivacyPage settings={view.settings} />;
    case "login": return <LoginPage email={view.email} error={view.error} />;
    case "admin": return <AdminApp initial={view.initial} />;
    case "not-found":
      return (
        <PublicFrame email={view.email}>
          <div className="container centered-page">
            <h1>გვერდი ვერ მოიძებნა</h1>
            <p>ვაკანსია შესაძლოა უკვე დახურულია.</p>
            <a className="button primary" href="/vacancies">აქტიური ვაკანსიები</a>
          </div>
        </PublicFrame>
      );
  }
}
