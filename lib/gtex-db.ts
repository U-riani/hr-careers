import { randomUUID } from "node:crypto";
import { database, inTransaction, sqlParameters } from "@/server/sqlite";
import type { Catalog, Vacancy, City, Location, Brand, Branch, Worksite, Question, Settings } from "./gtex-model";

export class AppError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const now = () => new Date().toISOString();
export const uid = randomUUID;

export function rows<T>(sql: string, ...args: unknown[]): T[] {
  return database().prepare(sql).all(...sqlParameters(args)) as T[];
}

export function one<T = Record<string, unknown>>(sql: string, ...args: unknown[]): T | null {
  return (database().prepare(sql).get(...sqlParameters(args)) as T | undefined) ?? null;
}

export function run(sql: string, ...args: unknown[]) {
  return database().prepare(sql).run(...sqlParameters(args));
}

export type SqlStatement = () => ReturnType<typeof run>;
export const statement = (sql: string, ...args: unknown[]): SqlStatement => () => run(sql, ...args);
export const transaction = <T>(action: () => T): T => inTransaction(database(), action);

export function batch(statements: SqlStatement[]) {
  if (statements.length) transaction(() => {
    for (const execute of statements) execute();
  });
}

export function getSettings():Settings{
 const data=rows<{key:string;value:string}>("SELECT key,value FROM settings");
 return Object.fromEntries(data.map(x=>[x.key,x.value]));
}
export function getCatalog(publicOnly=true):Catalog{
 const [city,loc,brand,branch,vac,sites,questions]=[
 rows<City>("SELECT * FROM cities ORDER BY sort_order,name"),rows<Location>("SELECT * FROM locations ORDER BY sort_order,name"),
 rows<Brand>("SELECT * FROM brands ORDER BY name"),rows<Branch>("SELECT * FROM branches ORDER BY name"),
 rows<Omit<Vacancy,"worksites"|"questions">>("SELECT * FROM vacancies ORDER BY published_at DESC,created_at DESC"),
 rows<Worksite>("SELECT * FROM vacancy_locations ORDER BY id"),rows<Question>("SELECT * FROM screening_questions ORDER BY sort_order,id"),
 ] as const;
 sites.sort((a,b)=>(city.find(x=>x.id===a.city_id)?.sort_order??999)-(city.find(x=>x.id===b.city_id)?.sort_order??999)||(loc.find(x=>x.id===a.location_id)?.sort_order??999)-(loc.find(x=>x.id===b.location_id)?.sort_order??999)||(branch.find(x=>x.id===a.branch_id)?.name||"").localeCompare(branch.find(x=>x.id===b.branch_id)?.name||""));
 if(!publicOnly)return {cities:city,locations:loc,brands:brand,branches:branch,vacancies:vac.map(v=>({...v,worksites:sites.filter(w=>w.vacancy_id===v.id),questions:questions.filter(q=>q.vacancy_id===v.id&&q.active)}))};
 const cities=city.filter(c=>c.active),locations=loc.filter(l=>l.active&&cities.some(c=>c.id===l.city_id));
 const brands=brand.filter(b=>b.active),branches=branch.filter(b=>b.active&&locations.some(l=>l.id===b.location_id)&&(!b.brand_id||brands.some(x=>x.id===b.brand_id)));
 const stamp=now();
 const worksites=sites.filter(w=>w.active&&cities.some(x=>x.id===w.city_id)&&(!w.location_id||locations.some(x=>x.id===w.location_id))&&(!w.branch_id||branches.some(x=>x.id===w.branch_id))&&(!w.brand_id||brands.some(x=>x.id===w.brand_id)));
 const vacancies=vac.filter(v=>(v.status==="active"||v.status==="scheduled")&&(!v.published_at||v.published_at<=stamp)&&(!v.closes_at||v.closes_at>stamp)).map(v=>({
  ...v,salary_min:v.salary_public?v.salary_min:null,salary_max:v.salary_public?v.salary_max:null,
  worksites:worksites.filter(w=>w.vacancy_id===v.id),questions:questions.filter(q=>q.vacancy_id===v.id&&q.active).map(q=>({...q,desired:"",weight:0,attention:0}))
 })).filter(v=>v.format==="remote"||v.worksites.length>0);
 return {cities,locations,brands,branches,vacancies};
}
export function errorResponse(error:unknown){
 if(error instanceof AppError)return Response.json({error:error.message},{status:error.status,headers:{"Cache-Control":"no-store"}});
 console.error("GTEX request failed",error instanceof Error?error.name:"unknown");
 return Response.json({error:"დაფიქსირდა შეცდომა. გთხოვთ, სცადოთ ხელახლა."},{status:500,headers:{"Cache-Control":"no-store"}});
}
export function sameOrigin(req:Request){
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site");
 if(origin&&origin!==new URL(req.url).origin)throw new AppError(403,"მოთხოვნის წყარო არასწორია.");
 if(site&&site==="cross-site")throw new AppError(403,"მოთხოვნის წყარო არასწორია.");
}
