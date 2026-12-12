import type { GuestSnapshot } from "@/server/guest-tracking";
export type CandidateProfile = { full_name:string; email:string; phone:string };
export type CandidateApplication = { snapshot:GuestSnapshot; status:string };
export const candidateStatus = (status:string) => ({
 new:"განაცხადი მიღებულია",review:"განხილვაშია",shortlist:"განხილვაშია",invite_pending:"განხილვაშია",reserve:"განხილვაშია",invited:"გასაუბრებაზე მოწვეული",interview:"გასაუბრება დაგეგმილია",offer:"სამუშაო შეთავაზება",hired:"დასაქმებულია",rejected:"არ შეირჩა",withdrawn:"განაცხადი გაუქმებულია"
} as Record<string,string>)[status] || "განაცხადი მიღებულია";
