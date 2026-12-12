export type City = {id:string;name:string;sort_order:number;active:number};
export type Location = {id:string;city_id:string;parent_id:string|null;name:string;type:string;aliases:string;sort_order:number;active:number};
export type Brand = {id:string;name:string;active:number};
export type Branch = {id:string;city_id:string;location_id:string;brand_id:string|null;name:string;address:string;map_url:string;active:number};
export type Worksite = {id:string;vacancy_id:string;city_id:string;location_id:string|null;branch_id:string|null;brand_id:string|null;active:number};
export type Question = {id:string;vacancy_id:string;prompt:string;type:string;desired:string;weight:number;required:number;attention:number;sort_order:number;active:number};
export type Vacancy = {
 id:string;slug:string;title:string;summary:string;introduction:string;duties:string;requirements:string;skills:string;benefits:string;
 category:string;department:string;employment:string;schedule:string;contract:string;duration:string;format:string;
 salary_min:number|null;salary_max:number|null;salary_public:number;openings:number|null;status:string;
 published_at:string|null;closes_at:string|null;start_date:string|null;end_date:string|null;linkedin_enabled:number;
 created_at:string;updated_at:string;worksites:Worksite[];questions:Question[];
};
export type Catalog = {cities:City[];locations:Location[];brands:Brand[];branches:Branch[];vacancies:Vacancy[]};
export type Preference = {city_id:string;location_id:string|null;preferred_branch_id:string|null;city_name?:string;location_name?:string;branch_name?:string};
export type SearchFilters = {city?:string;location?:string;brand?:string;branch?:string;category?:string;employment?:string;schedule?:string;contract?:string;keyword?:string;sort?:string};
export type AdminActor = {id:string;principal_id:string;email:string;name:string;role:"super"|"recruiter"|"branch";branchIds:string[]};
export type Settings = Record<string,string>;
export type Application = {id:string;reference:string;is_test?:number;recruiter_id?:string|null;candidate_id:string;vacancy_id:string;vacancy_title:string;full_name:string;phone:string;email:string;status:string;score:number;score_json:string;source:string;comment:string;linkedin:string;assigned_branch_id:string|null;favorite:number;rating:number;consent_version:string;applied_at:string;updated_at:string;preferences:Preference[];has_cv:number;last_contact:string|null;experience?:string};
export const communicationChannelLabel=(channel:string)=>channel==="email"?"ელფოსტა":channel==="sms"?"SMS":channel==="whatsapp"?"WhatsApp":channel;
export type Template = {id:string;channel:string;name:string;subject:string;body:string;active:number};

export const CATEGORIES = {retail:"მაღაზიები / რითეილი",office:"ბექ-ოფისი",logistics:"საწყობი და ლოჯისტიკა",technical:"ტექნიკური"};
export const EMPLOYMENT = {full:"სრული განაკვეთი",part:"ნახევარი განაკვეთი",hourly:"საათობრივი"};
export const SCHEDULES = {shift:"ცვლებში",fixed:"ფიქსირებული",flexible:"მოქნილი"};
export const CONTRACTS = {standard:"სტანდარტული",indefinite:"უვადო",fixed:"ვადიანი",temporary:"დროებითი",internship:"სტაჟირება",daily:"დღიური / მოწვევით"};
export const FORMATS = {onsite:"ადგილზე",hybrid:"ჰიბრიდული",remote:"დისტანციური"};
export const VACANCY_STATUSES = {draft:"მონახაზი",scheduled:"დაგეგმილი",active:"აქტიური",paused:"შეჩერებული",expired:"ვადაგასული",archived:"არქივი"};
export const PIPELINE = {new:"ახალი",review:"გადასახედი",shortlist:"მოკლე სიაში",invite_pending:"მოწვევა გასაგზავნია",invited:"ინტერვიუზე მოწვეული",interview:"ინტერვიუ დაგეგმილია",reserve:"რეზერვი",offer:"შეთავაზება გაგზავნილია",hired:"აყვანილი",rejected:"უარყოფილი",withdrawn:"კანდიდატმა უარი თქვა"};
export const LOCATION_TYPES = {district:"უბანი",mall:"სავაჭრო ცენტრი",street:"ქუჩა",address:"მისამართი",landmark:"ობიექტი",other:"სხვა"};
export const ROLES = {super:"სუპერ ადმინისტრატორი",recruiter:"HR რეკრუტერი",branch:"ფილიალის მენეჯერი"};
export const SOURCES = {website:"GTEX-ის ვებგვერდი",facebook:"Facebook",instagram:"Instagram",linkedin:"LinkedIn",recommendation:"რეკომენდაცია",jobs:"ვაკანსიების პორტალი",other:"სხვა"};
export function label(map:Record<string,string>,value:string|null|undefined){return value ? map[value]||value : "";}
export function normalizePhone(input:string):string|null {
 let value=input.trim().replace(/[\s().-]/g,"");
 if(/^5\d{8}$/.test(value))value="+995"+value;
 else if(/^995\d{9}$/.test(value))value="+"+value;
 else if(value.startsWith("00"))value="+"+value.slice(2);
 return /^\+[1-9]\d{7,14}$/.test(value)?value:null;
}
// Compose the displayed Georgian date ourselves: ICU locale data differs across
// Node.js and browsers. Numeric parts use a fixed calendar, time zone and digits.
const georgianMonths=["იან.","თებ.","მარ.","აპრ.","მაი.","ივნ.","ივლ.","აგვ.","სექ.","ოქტ.","ნოე.","დეკ."];
const tbilisiDateParts=new Intl.DateTimeFormat("en-US",{
 timeZone:"Asia/Tbilisi",calendar:"gregory",numberingSystem:"latn",
 year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23",
});
function displayDate(value:string){
 // ISO date-only values are calendar dates; zone-less ISO timestamps are UTC,
 // not the machine's local time. Persisted application timestamps are ISO UTC.
 const normalized=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)?value+"Z":value;
 const date=new Date(normalized);
 if(!Number.isFinite(date.getTime()))return null;
 return Object.fromEntries(tbilisiDateParts.formatToParts(date).map(p=>[p.type,p.value]));
}
export const dateText=(value?:string|null,withTime=false)=>{
 if(!value)return "—";
 const p=displayDate(value);
 if(!p)return value;
 const date=Number(p.day)+" "+georgianMonths[Number(p.month)-1]+" "+p.year;
 return withTime?date+", "+p.hour+":"+p.minute:date;
};
export function tbilisiDateKey(value:Date){
 const p=displayDate(value.toISOString());
 return p?p.year+"-"+p.month+"-"+p.day:"";
}
export function locationIncludes(locations:Location[],parentId:string,childId:string|null):boolean {
 if(!childId)return false;
 const seen=new Set<string>();let current:string|null=childId;
 while(current&&!seen.has(current)){if(current===parentId)return true;seen.add(current);current=locations.find(l=>l.id===current)?.parent_id||null;}
 return false;
}
export function siteLabel(c:Catalog,w:Worksite){
 const city=c.cities.find(x=>x.id===w.city_id)?.name||"";
 const loc=c.locations.find(x=>x.id===w.location_id)?.name;
 return city+(loc?" · "+loc:" · ლოკაცია დაზუსტდება");
}
export function branchLabel(c:Catalog,id:string|null|undefined){
 const b=c.branches.find(x=>x.id===id);return b?b.name+(b.address?" · "+b.address:""):"";
}
export function worksiteMatch(c:Catalog,w:Worksite,f:SearchFilters){
 return (!f.city||w.city_id===f.city)&&(!f.location||locationIncludes(c.locations,f.location,w.location_id))&&(!f.brand||w.brand_id===f.brand)&&(!f.branch||w.branch_id===f.branch);
}
export function matchingWorksites(c:Catalog,v:Vacancy,f:SearchFilters){return v.worksites.filter(w=>worksiteMatch(c,w,f));}
export function filterVacancies(c:Catalog,f:SearchFilters):Vacancy[]{
 const q=(f.keyword||"").trim().toLocaleLowerCase();
 const found=c.vacancies.filter(v=>{
  if(f.category&&v.category!==f.category||f.employment&&v.employment!==f.employment||f.schedule&&v.schedule!==f.schedule||f.contract&&v.contract!==f.contract)return false;
  const ws=matchingWorksites(c,v,f);
  if((f.city||f.location||f.brand||f.branch)&&!ws.length)return false;
  if(!q)return true;
  if([v.title,v.summary,v.department,label(CATEGORIES,v.category)].some(t=>t.toLocaleLowerCase().includes(q)))return true;
  return ws.some(w=>{
    const loc=c.locations.find(l=>l.id===w.location_id),b=c.branches.find(x=>x.id===w.branch_id);
    const brand=c.brands.find(x=>x.id===w.brand_id);
    return [siteLabel(c,w),loc?.aliases,b?.name,b?.address,brand?.name].filter(Boolean).join(" ").toLocaleLowerCase().includes(q);
  });
 });
 return found.sort((a,b)=>f.sort==="closing"?(a.closes_at||"9999").localeCompare(b.closes_at||"9999"):f.sort==="city"?siteLabel(c,a.worksites[0]||{city_id:"",location_id:null} as Worksite).localeCompare(siteLabel(c,b.worksites[0]||{city_id:"",location_id:null} as Worksite)):(b.published_at||b.created_at).localeCompare(a.published_at||a.created_at));
}
export function calculateScore(questions:Question[],answers:Record<string,string>,locationEligible:boolean,hasCV:boolean){
 let total=0,earned=0;
 const result=questions.map(q=>{
  const weight=q.type==="yesno"?Math.max(0,q.weight):0,ans=answers[q.id]||"";
  const correct=weight>0&&ans===q.desired;
  total+=weight;earned+=correct?weight:0;
  return {question_id:q.id,prompt:q.prompt,answer:ans,awarded:correct?weight:0,flag:q.attention===1&&ans!==q.desired?1:0};
 });
 const screening=total?Math.round(80*earned/total):0;
 const location=locationEligible?15:0,cv=hasCV?5:0;
 return {score:screening+location+cv,screening,location,cv,earned,total,answers:result,flags:result.filter(x=>x.flag).length};
}
export function preferredWorksites(c:Catalog,v:Vacancy,p:Preference){
 return v.worksites.filter(w=>w.city_id===p.city_id&&(!p.location_id||locationIncludes(c.locations,p.location_id,w.location_id))&&(!p.preferred_branch_id||w.branch_id===p.preferred_branch_id));
}
export function prettyPreference(c:Catalog,p:Preference){
 const city=p.city_name||c.cities.find(x=>x.id===p.city_id)?.name||"";
 const loc=p.location_name||c.locations.find(x=>x.id===p.location_id)?.name||"ყველა ლოკაცია";
 const branch=p.branch_name||branchLabel(c,p.preferred_branch_id);
 return city+" · "+loc+(branch?" · "+branch:"");
}
export function formatTemplate(template:string,values:Record<string,string>){
 return template.replace(/\{([a-z_]+)\}/g,(_m,key:string)=>values[key]||"");
}
export function csvEscape(value:unknown){
 let s=String(value??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}
