import { candidateStatus } from "@/web/candidate-types";
export const notificationEvents=[
 {key:"review",label:"განაცხადი განხილვაშია",description:"Review / Shortlist / Invite Pending / Reserve"},
 {key:"invited",label:"გასაუბრებაზე მოწვევა",description:"სტატუსის შეცვლა"},
 {key:"interview",label:"გასაუბრება დაგეგმილია",description:"სტატუსის შეცვლა"},
 {key:"interview_update",label:"გასაუბრების განახლება",description:"თარიღის ან მისამართის ცვლილება"},
 {key:"interview_cancelled",label:"გასაუბრების გაუქმება",description:"HR-ის მიერ გაუქმება"},
 {key:"interview_reminder",label:"გასაუბრების შეხსენება",description:"გასაუბრებამდე 2 საათით ადრე"},
 {key:"offer",label:"სამუშაო შეთავაზება",description:"სტატუსის შეცვლა"},
 {key:"hired",label:"კანდიდატი აყვანილია",description:"სტატუსის შეცვლა"},
 {key:"rejected",label:"კანდიდატი არ შეირჩა",description:"სტატუსის შეცვლა"},
 {key:"withdrawn",label:"განაცხადი გაუქმებულია",description:"HR-ის მიერ სტატუსის შეცვლა"},
] as const;
export type NotificationEvent=typeof notificationEvents[number]["key"];
export type RuleChannel="email"|"sms";
export type NotificationRule={event:NotificationEvent;channel:RuleChannel;enabled:boolean;template_id:string|null};
export const notificationVariables=["reference","status","event","tracking_link","position","name","interview_date","address","contact","signature"] as const;
export function eventForStatus(status:string):NotificationEvent|null{
 const key=["review","invited","interview","offer","hired","rejected","withdrawn"].find(k=>candidateStatus(k)===status);
 return (key as NotificationEvent|undefined)||null;
}
export function notificationEvent(kind:string,status:string):NotificationEvent|null{
 return kind==="status"?eventForStatus(status):notificationEvents.find(e=>e.key===kind)?.key||null;
}
export function unsupportedVariables(text:string){
 return [...new Set(Array.from(text.matchAll(/\{([^{}]+)\}/g),m=>m[1]).filter(k=>!(notificationVariables as readonly string[]).includes(k)))];
}
export function defaultNotificationText(event:NotificationEvent){
 const eventText=event==="interview_reminder"?"გასაუბრების შეხსენება.":event==="interview_cancelled"?"გასაუბრება გაუქმებულია.":event==="interview_update"?"გასაუბრების ინფორმაცია განახლდა.":"სტატუსი განახლდა.";
 return {subject:"GTEX — განაცხადის განახლება",body:"GTEX: განაცხადი {reference} — "+eventText+" დეტალებისთვის მოითხოვეთ ახალი ბმული: {tracking_link}"};
}
