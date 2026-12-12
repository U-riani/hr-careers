import { sessionHash } from "@/server/identity";
import { AppError, one, rows, now, uid, statement } from "./gtex-db";
import type { AdminActor } from "./gtex-model";

export function getAdmin(request: Request): AdminActor | null {
  const hash = sessionHash(request);
  if (!hash) return null;

  const user = one<Pick<AdminActor, "id" | "role" | "email" | "name">>(
    `SELECT u.id,u.email,u.name,u.role FROM node_sessions s
     JOIN admin_users u ON u.id=s.admin_id
     WHERE s.token_hash=? AND s.expires_at>? AND u.active=1`, hash, Date.now(),
  );
  if (!user || !["super", "recruiter", "branch"].includes(user.role)) return null;

  const branches = user.role === "branch" ? rows<{ branch_id: string }>(
    "SELECT branch_id FROM admin_permissions WHERE admin_id=?", user.id,
  ) : [];
  return { ...user, principal_id: user.id, name: user.name || user.email, branchIds: branches.map(branch => branch.branch_id) };
}

export function requireAdmin(request: Request) {
  const actor = getAdmin(request);
  if (!actor) throw new AppError(403, "ადმინისტრაციულ სივრცეზე წვდომა არ გაქვთ.");
  return actor;
}

export function requireHR(actor:AdminActor){if(actor.role==="branch")throw new AppError(403,"ეს მოქმედება მხოლოდ HR-ს შეუძლია.");}
export function requireSuper(actor:AdminActor){if(actor.role!=="super")throw new AppError(403,"ეს მოქმედება მხოლოდ სუპერ ადმინისტრატორს შეუძლია.");}
export function scope(actor:AdminActor,alias="a"):{sql:string;args:string[]}{
 const branch=actor.role==="branch"?{sql:"EXISTS (SELECT 1 FROM admin_permissions ap WHERE ap.admin_id=? AND ap.branch_id="+alias+".assigned_branch_id)",args:[actor.id]}:{sql:"1=1",args:[]};
 const local=process.argv.includes("--dev") && ["127.0.0.1","localhost","::1"].includes(process.env.HOST||"127.0.0.1") && !process.env.PUBLIC_ORIGIN && !process.env.TRUSTED_PROXY_IPS;
 return {...branch,sql:local?branch.sql:"("+branch.sql+") AND "+alias+".is_test=0"};
}
export async function assertApplication(actor:AdminActor,id:string){
 const s=scope(actor);const result=await one<{id:string;candidate_id:string;vacancy_id:string;status:string;assigned_branch_id:string|null;email:string;phone:string}>("SELECT a.id,a.candidate_id,a.vacancy_id,a.status,a.assigned_branch_id,a.email,a.phone FROM applications a WHERE a.id=? AND "+s.sql,id,...s.args);
 if(!result)throw new AppError(404,"განაცხადი ვერ მოიძებნა ან წვდომა შეზღუდულია.");return result;
}
export function auditStatement(actor:AdminActor,action:string,entity:string,entityId="",details=""){
 return statement("INSERT INTO audit_logs(id,actor_id,actor_name,action,entity,entity_id,details,created_at) VALUES (?,?,?,?,?,?,?,?)",uid(),actor.id,actor.name,action,entity,entityId,details,now());
}
export async function audit(actor:AdminActor,action:string,entity:string,entityId="",details=""){
 auditStatement(actor,action,entity,entityId,details)();
}
