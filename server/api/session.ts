import { AppError, errorResponse, sameOrigin } from "@/lib/gtex-db";
import { rateLimit } from "@/server/rate-limit";
import { signIn, signOut } from "@/server/identity";

function redirect(path: string, cookie?: string) {
  const headers = new Headers({ Location: path, "Cache-Control": "private, no-store" });
  if (cookie) headers.set("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

export async function login(request: Request, clientIp: string | undefined) {
  try {
    sameOrigin(request);
    const form = await request.formData().catch(() => null);
    const email = String(form?.get("email") ?? "").trim().toLowerCase();
    const password = String(form?.get("password") ?? "");
    if (!email || email.length > 200 || !password || Buffer.byteLength(password) > 256) {
      return redirect("/admin?login=invalid");
    }

    if (clientIp) rateLimit("login-ip:" + clientIp, 30);
    rateLimit("login-email:" + email, 10);
    const cookie = await signIn(request, email, password);
    return cookie ? redirect("/admin", cookie) : redirect("/admin?login=invalid");
  } catch (error) {
    if (error instanceof AppError && error.status === 429) return redirect("/admin?login=limited");
    return errorResponse(error);
  }
}

export function logout(request: Request) {
  try {
    sameOrigin(request);
    return redirect("/", signOut(request));
  } catch (error) {
    return errorResponse(error);
  }
}
