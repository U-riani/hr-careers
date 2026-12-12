import type { GuestSnapshot } from "@/server/guest-tracking";
export type CandidateProfile = { full_name:string; email:string; phone:string };
export type CandidateApplication = { snapshot:GuestSnapshot; status:string; timeline?:{status:string;at:string}[]; canWithdraw?:boolean; interviews?:{id:string;date_time:string;location:string;status:string;candidate_response:string}[] };
export const candidateStatus = (status:string) => ({
 new:"განაცხადი მიღებულია",review:"განხილვაშია",shortlist:"განხილვაშია",invite_pending:"განხილვაშია",reserve:"განხილვაშია",invited:"გასაუბრებაზე მოწვეული",interview:"გასაუბრება დაგეგმილია",offer:"სამუშაო შეთავაზება",hired:"დასაქმებულია",rejected:"არ შეირჩა",withdrawn:"განაცხადი გაუქმებულია"
} as Record<string,string>)[status] || "განაცხადი მიღებულია";

export type CandidateNotificationPreferences={email:boolean;sms:boolean};
export type CandidateNotification={id:string;public_status:string;created_at:string;read_at:string|null;reference:string;vacancy:string};
export type CandidateNotificationInbox={items:CandidateNotification[];unread:number;preferences:CandidateNotificationPreferences};

export type CandidateWorkspace={saved:{id:string;title:string;slug:string;created_at:string;active:boolean}[];cv:{version_id:string;original_name:string;mime:string;updated_at:string}|null};
