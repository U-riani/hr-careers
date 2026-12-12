import type { Overview } from "@/components/gtex/admin-shared";
import type { Catalog, SearchFilters, Settings, Vacancy } from "@/lib/gtex-model";

export type JobPage = {
  catalog: Catalog;
  vacancy: Vacancy;
  city: string;
  location: string;
  email: string;
  settings: Settings;
};

import type { CandidateProfile, CandidateApplication, CandidateNotificationInbox, CandidateWorkspace } from "./candidate-types";

export type PageView = (
  | { kind: "home" | "directory"; catalog: Catalog; initial: SearchFilters; email: string }
  | ({ kind: "vacancy" | "apply" } & JobPage)
  | { kind: "privacy"; settings: Settings }
  | { kind: "receipt"; ref: string; email: string; tracking?: boolean; notificationFailed?: boolean }
  | { kind: "login"; error: string; email: string }
  | { kind: "admin"; initial: Overview }
  | { kind: "not-found"; email: string }
  | { kind: "candidate-auth"; mode:"login"|"register"|"reset"; email:string; consentVersion:string; emailReady:boolean }
  | { kind: "candidate-profile"; email:string; privacyEmail?:string; profile:CandidateProfile; applications:CandidateApplication[]; inbox:CandidateNotificationInbox; workspace:CandidateWorkspace; selectedReference?:string; initialTab:"overview"|"profile"|"applications"|"notifications"|"preferences"|"cv"|"saved"; saved:boolean }
) & { candidate?:CandidateProfile|null };
