import { z } from "zod";
import { AppError, one, rows, run, uid, now, getCatalog, getSettings, errorResponse, sameOrigin, transaction } from "@/lib/gtex-db";
import { ensureSeed } from "@/lib/gtex-seed";
import { calculateScore, normalizePhone, preferredWorksites, type Question } from "@/lib/gtex-model";
import { allowTestApplication, allowTestRateLimitBypass } from "@/server/local-testing";
import { recordCandidateNotification } from "@/server/candidate-notifications";
import { candidateStatus } from "@/web/candidate-types";
import { getCandidate } from "@/server/candidate-accounts";
import { enqueueTrackingNotification, processTrackingNotification } from "@/server/tracking-notification-queue";
import { rateLimit } from "@/server/rate-limit";
import { guestTrackingEnabled, trackingOrigin } from "@/server/notifications";
import { verificationSchema, checkContact, consumeContact, type GuestSnapshot } from "@/server/guest-tracking";

const nullableID=z.string().max(100).nullable();
const schema=z.object({
 vacancy_id:z.string().min(1).max(100),full_name:z.string().trim().min(2).max(100),phone:z.string().trim().min(7).max(30),
 email:z.union([z.literal(""),z.string().trim().email().max(200)]).default(""),
 preferences:z.array(z.object({city_id:z.string().max(100),location_id:nullableID,preferred_branch_id:nullableID})).max(30),
 answers:z.record(z.string().max(100),z.string().max(700)),comment:z.string().max(1000).default(""),linkedin:z.string().max(400).default(""),
 source:z.enum(["website","facebook","instagram","linkedin","recommendation","jobs","other"]).default("website"),
 notification_sms:z.boolean().default(false), notification_email:z.boolean().default(false), sms_proof:verificationSchema.optional(), email_proof:verificationSchema.optional(),
 consent:z.literal(true),consent_version:z.string().max(80),token:z.string().uuid(),website:z.string().max(200).default(""),
});
async function validateCV(file:File){
 const ext=file.name.toLowerCase().split(".").pop();
 const expected:Record<string,string>={pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
 if(!ext||!expected[ext]||file.size>5*1024*1024||file.size<=0)throw new AppError(400,"CV უნდა იყოს PDF, DOC ან DOCX, მაქსიმუმ 5 MB.");
 if(file.type&&file.type!==expected[ext]&&file.type!=="application/octet-stream"&&!(ext==="docx"&&file.type==="application/zip"))throw new AppError(400,"ფაილის ტიპი არ შეესაბამება ფორმატს.");
 const bytes=new Uint8Array(await file.arrayBuffer());
 const valid=ext==="pdf"?new TextDecoder().decode(bytes.slice(0,5))==="%PDF-":ext==="doc"?[208,207,17,224,161,177,26,225].every((n,i)=>bytes[i]===n):bytes[0]===80&&bytes[1]===75&&new TextDecoder().decode(bytes).includes("word/");
 if(!valid)throw new AppError(400,"ფაილის შიგთავსი არ შეესაბამება მითითებულ ფორმატს.");
 const name=file.name.replace(/[^\p{L}\p{N} ._()-]/gu,"_").slice(-150);
 return {bytes,mime:expected[ext],name};
}

const noStore = { "Cache-Control": "no-store" };

function getReceipt(token: string, vacancy: string, phone: string) {
  return one<{ reference: string }>(
    "SELECT reference FROM applications WHERE submission_token=? AND vacancy_id=? AND phone=?",
    token, vacancy, phone,
  );
}

export async function POST(request: Request, clientIp: string | undefined) {
  try {
    sameOrigin(request);
    const form = await request.formData().catch(() => null);
    const raw = form?.get("payload");
    if (typeof raw !== "string" || raw.length > 30_000) {
      throw new AppError(400, "შეავსეთ განაცხადის ფორმა.");
    }
    let parsed: unknown;
    try { parsed = JSON.parse(raw); }
    catch { throw new AppError(400, "შეამოწმეთ განაცხადის ველები."); }

    const result = schema.safeParse(parsed);
    if (!result.success) throw new AppError(400, "შეამოწმეთ სავალდებულო ველები, ელფოსტა და თანხმობა.");
    const data = result.data;
    if (data.website) throw new AppError(400, "განაცხადი ვერ მივიღეთ.");
    const phone = normalizePhone(data.phone);
    if (!phone) throw new AppError(400, "მიუთითეთ სწორი ტელეფონის ნომერი, მაგ. 5XX XXX XXX.");

    await ensureSeed();
    const existing = getReceipt(data.token, data.vacancy_id, phone);
    if (existing) return Response.json(existing, { headers: noStore });
    if(!allowTestRateLimitBypass(request,"sms",phone,clientIp)) {
      rateLimit("phone:" + phone, 8);
      if (clientIp) rateLimit("ip:" + clientIp, 40);
    }

    const account = getCandidate(request);
    const isTest = allowTestApplication(request,phone,clientIp);
    const tracking = guestTrackingEnabled();
    let smsTo = "", emailTo = "";
    if (tracking) {
      trackingOrigin();
      if (!data.notification_sms && !data.notification_email) throw new AppError(400, "აირჩიეთ შეტყობინების მინიმუმ ერთი მეთოდი.");
      if (data.notification_sms) smsTo = checkContact("sms",phone,data.sms_proof);
      if (data.notification_email) emailTo = checkContact("email",data.email,data.email_proof);
    }
    const upload = form?.get("cv");
    const cv = upload instanceof File && upload.size > 0 ? await validateCV(upload) : null;
    let createdId = "";
    const notificationJobs:string[]=[];
    const response = transaction(() => {
      const existing = getReceipt(data.token, data.vacancy_id, phone);
      if (existing) return Response.json(existing, { headers: noStore });

      const catalog = getCatalog();
      const settings = getSettings();
      const vacancy = catalog.vacancies.find(v => v.id === data.vacancy_id);
      if (!vacancy) throw new AppError(409, "ვაკანსია აღარ არის აქტიური.");
      if (data.consent_version !== settings.privacy_version) {
        throw new AppError(409, "მონაცემთა დაცვის ინფორმაცია შეიცვალა. განაახლეთ გვერდი.");
      }
      if (vacancy.format !== "remote" && !data.preferences.length) {
        throw new AppError(400, "აირჩიეთ სასურველი სამუშაო ლოკაცია.");
      }
      if (new Set(data.preferences.map(p => p.city_id)).size > 1) {
        throw new AppError(400, "აირჩიეთ ერთი ქალაქი და მისი ლოკაციები.");
      }
      if (data.preferences.length > 1 && data.preferences.some(p => !p.location_id)) {
        throw new AppError(400, "აირჩიეთ ან ყველა ლოკაცია, ან კონკრეტული ლოკაციები.");
      }

      const preferenceKeys = new Set<string>();
      const preferences = data.preferences.map(preference => {
        const key = JSON.stringify([preference.city_id, preference.location_id, preference.preferred_branch_id]);
        if (preferenceKeys.has(key)) throw new AppError(400, "ლოკაცია დუბლირებულია.");
        preferenceKeys.add(key);
        const city = catalog.cities.find(c => c.id === preference.city_id);
        const location = catalog.locations.find(l => l.id === preference.location_id && l.city_id === preference.city_id);
        const branch = catalog.branches.find(b => b.id === preference.preferred_branch_id);
        if (!city || (preference.location_id && !location) || (preference.preferred_branch_id && !branch) ||
            !preferredWorksites(catalog, vacancy, preference).length) {
          throw new AppError(400, "მითითებული ლოკაცია ამ ვაკანსიისთვის აღარ არის ხელმისაწვდომი.");
        }
        return { ...preference, city_name: city.name, location_name: location?.name || "", branch_name: branch?.name || "" };
      });

      const questions = rows<Question>(
        "SELECT * FROM screening_questions WHERE vacancy_id=? AND active=1 ORDER BY sort_order", data.vacancy_id,
      );
      const answers: Record<string, string> = {};
      for (const question of questions) {
        const answer = (data.answers[question.id] || "").trim();
        if (question.required && !answer) throw new AppError(400, "უპასუხეთ ყველა სავალდებულო კითხვას.");
        if (question.type === "yesno" && answer && !["yes", "no"].includes(answer)) {
          throw new AppError(400, "აირჩიეთ კი ან არა.");
        }
        answers[question.id] = answer;
      }

      const stamp = now();
      run("INSERT OR IGNORE INTO candidates(id,phone,full_name,email,created_at) VALUES (?,?,?,?,?)",
        uid(), phone, data.full_name, data.email, stamp);
      const candidate = one<{ id: string }>("SELECT id FROM candidates WHERE phone=?", phone);
      if (!candidate) throw new Error("Candidate write failed");
      if (!isTest && one("SELECT id FROM applications WHERE candidate_id=? AND vacancy_id=? AND is_test=0", candidate.id, vacancy.id)) {
        throw new AppError(409, "ამ ტელეფონის ნომრით ამ ვაკანსიაზე განაცხადი უკვე მიღებულია. დამატებითი ინფორმაციისთვის დაგვიკავშირდით.");
      }
      if (one("SELECT id FROM applications WHERE submission_token=?", data.token)) {
        throw new AppError(409, "განაახლეთ გვერდი და ხელახლა შეავსეთ განაცხადი.");
      }

      const id = uid();
      const reference = "GTX-" + id.replace(/-/g, "").slice(0, 10).toUpperCase();
      const scoring = calculateScore(questions, answers, vacancy.format === "remote" || preferences.length > 0, Boolean(cv));
      const { answers: scoredAnswers, score, ...scoreSummary } = scoring;
      run(
        `INSERT INTO applications(id,reference,submission_token,candidate_id,vacancy_id,full_name,phone,email,
          status,score,score_json,source,comment,linkedin,consent_version,applied_at,updated_at,is_test) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, reference, data.token, candidate.id, vacancy.id, data.full_name, phone, data.email, "new", score,
        JSON.stringify(scoreSummary), data.source, data.comment, vacancy.linkedin_enabled ? data.linkedin : "",
        data.consent_version, stamp, stamp, isTest?1:0,
      );
      for (const preference of preferences) {
        run(
          `INSERT INTO application_location_preferences
           (id,application_id,city_id,location_id,preferred_branch_id,city_name,location_name,branch_name) VALUES (?,?,?,?,?,?,?,?)`,
          uid(), id, preference.city_id, preference.location_id, preference.preferred_branch_id,
          preference.city_name, preference.location_name, preference.branch_name,
        );
      }
      for (const answer of scoredAnswers) {
        run("INSERT INTO application_answers(id,application_id,question_id,prompt,answer,awarded,flag) VALUES (?,?,?,?,?,?,?)",
          uid(), id, answer.question_id, answer.prompt, answer.answer, answer.awarded, answer.flag);
      }
      if (cv) {
        const storageKey = "cv/" + id + "/" + uid();
        run("INSERT INTO candidate_files(id,application_id,storage_key,original_name,mime,size,uploaded_at) VALUES (?,?,?,?,?,?,?)",
          uid(), id, storageKey, cv.name, cv.mime, cv.bytes.length, stamp);
        run("INSERT INTO node_cv_files(storage_key,content) VALUES (?,?)", storageKey, cv.bytes);
      }
      run("INSERT INTO application_status_history(id,application_id,to_status,actor,created_at) VALUES (?,?,'new','კანდიდატი',?)",
        uid(), id, stamp);
      const snapshot: GuestSnapshot = { reference, vacancy:vacancy.title, full_name:data.full_name, phone, email:data.email, applied_at:stamp, comment:data.comment, linkedin:vacancy.linkedin_enabled?data.linkedin:"", source:data.source, preferences, answers:scoredAnswers.map(a=>({prompt:a.prompt,answer:a.answer})), cv:cv?.name||"" };
      if(account) {
        if(getCandidate(request)?.id!==account.id)throw new AppError(401,"ხელახლა შედით ანგარიშში.");
        run("INSERT INTO candidate_account_applications(application_id,account_id,snapshot) VALUES (?,?,?)",id,account.id,JSON.stringify(snapshot));
        recordCandidateNotification(id,uid(),candidateStatus("new"));
      }
      if (tracking) {
        if (smsTo && data.sms_proof) consumeContact(data.sms_proof);
        if (emailTo && data.email_proof) consumeContact(data.email_proof);
        run("INSERT INTO guest_application_access(application_id,snapshot,sms_destination,email_destination) VALUES (?,?,?,?)",id,JSON.stringify(snapshot),smsTo,emailTo);
        if(smsTo) notificationJobs.push(enqueueTrackingNotification(id,"sms"));
        if(emailTo) notificationJobs.push(enqueueTrackingNotification(id,"email"));
        createdId=id;
      }
      return Response.json({ reference }, { status: 201, headers: noStore });
    });
    if (createdId) {
      const delivery = await Promise.allSettled(notificationJobs.map(processTrackingNotification));
      const reference = (await response.json() as {reference:string}).reference;
      return Response.json({reference, notificationFailed:delivery.some(r=>r.status==="rejected"||!r.value)}, {status:201,headers:noStore});
    }
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
