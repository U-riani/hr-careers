import { ensureSeed } from "@/lib/gtex-seed";
import { AppError,errorResponse,sameOrigin } from "@/lib/gtex-db";
import { requireAdmin } from "@/lib/gtex-auth";
import { overview,listApplications,applicationDetail,csvExport,cvDownload,retentionPreview,interviewSchedule,reports,reportExport } from "@/lib/gtex-admin-data";
import { adminAction } from "@/lib/gtex-admin-actions";
import { dailyRetentionJob } from "@/lib/gtex-retention-job";
const noCache={"Cache-Control":"private, no-store"};
export async function GET(req:Request){
 try{
  await ensureSeed();const actor=requireAdmin(req),params=new URL(req.url).searchParams,view=params.get("view")||"overview";
  if(view==="export")return await csvExport(actor,params);
  if(view==="cv")return await cvDownload(actor,params.get("id")||"",params.get("mode")==="preview");
  if(view==="applications")return Response.json(await listApplications(actor,params),{headers:noCache});
  if(view==="detail")return Response.json(await applicationDetail(actor,params.get("id")||""),{headers:noCache});
  if(view==="reports")return Response.json(await reports(actor,params),{headers:noCache});
  if(view==="report-export")return await reportExport(actor,params);
  if(view==="interviews")return Response.json(await interviewSchedule(actor,params),{headers:noCache});
  if(view==="retention")return Response.json(await retentionPreview(actor),{headers:noCache});
  if(view==="overview"){if(actor.role==="super"){try{dailyRetentionJob();}catch{console.error("GTEX retention maintenance paused");}}return Response.json(await overview(actor),{headers:noCache});}
  throw new AppError(400,"უცნობი მოთხოვნა.");
 }catch(e){return errorResponse(e);}
}
export async function POST(req:Request){
 try{
  sameOrigin(req);await ensureSeed();const actor=requireAdmin(req);
  if(Number(req.headers.get("content-length")||0)>300_000)throw new AppError(413,"მოთხოვნა ზედმეტად დიდია.");
  const payload=await req.json().catch(()=>null) as {action?:string;data?:unknown}|null;if(typeof payload?.action!=="string")throw new AppError(400,"არასწორი მოთხოვნა.");
  return Response.json(await adminAction(actor,payload.action,payload.data),{headers:noCache});
 }catch(e){return errorResponse(e);}
}
