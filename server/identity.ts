import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { one, run, now, uid, transaction } from "@/lib/gtex-db";

const sessionSeconds = 8 * 60 * 60;
const missingAccountSalt = randomBytes(16);
const missingAccountHash = randomBytes(64);

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export const ownerEmail = () => process.env.GTEX_OWNER_EMAIL?.trim().toLowerCase();

function authCookie(request: Request) {
  const secure = new URL(request.url).protocol === "https:";
  return {
    name: secure ? "__Host-gtex_session" : "gtex_session",
    flags: "Path=/; HttpOnly; SameSite=Lax" + (secure ? "; Secure" : ""),
  };
}

export function sessionHash(request: Request) {
  const name = authCookie(request).name + "=";
  const cookie = request.headers.get("cookie")?.split(";").map(part => part.trim());
  const token = cookie?.find(part => part.startsWith(name))?.slice(name.length);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? tokenHash(token) : null;
}

export function hashPassword(password: string, salt: Uint8Array) {
  const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, options, (error, hash) => {
      if (error) reject(error);
      else resolve(hash);
    });
  });
}

export async function setAdminPassword(rawEmail: string, password: string) {
  const email = rawEmail.trim().toLowerCase();
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid admin email address.");
  }
  if (password.length < 14 || Buffer.byteLength(password) > 256) {
    throw new Error("Use a password with at least 14 characters and at most 256 UTF-8 bytes.");
  }

  const salt = randomBytes(16);
  const hash = await hashPassword(password, salt);
  transaction(() => {
    if (email === ownerEmail()) {
      run(
        `INSERT INTO admin_users(id,email,name,role,active,created_at) VALUES (?,?,?,'super',1,?)
         ON CONFLICT(email) DO UPDATE SET role='super',active=1`,
        uid(), email, process.env.GTEX_OWNER_NAME?.trim() || "GTEX HR", now(),
      );
    }
    const user = one<{ id: string }>("SELECT id FROM admin_users WHERE email=? AND active=1", email);
    if (!user) throw new Error("Add and activate this email in the HR user directory first.");

    run(
      `INSERT INTO node_credentials(admin_id,salt,password_hash) VALUES (?,?,?)
       ON CONFLICT(admin_id) DO UPDATE SET salt=excluded.salt,password_hash=excluded.password_hash`,
      user.id, salt, hash,
    );
    run("DELETE FROM node_sessions WHERE admin_id=?", user.id);
  });
}

export async function signIn(request: Request, email: string, password: string) {
  const account = one<{ id: string; salt: Uint8Array; password_hash: Uint8Array }>(
    `SELECT u.id,c.salt,c.password_hash FROM admin_users u
     JOIN node_credentials c ON c.admin_id=u.id WHERE u.email=? AND u.active=1`, email,
  );
  const hash = await hashPassword(password, account?.salt ?? missingAccountSalt);
  if (!timingSafeEqual(hash, account?.password_hash ?? missingAccountHash) || !account) return null;

  const token = randomBytes(32).toString("base64url");
  const clock = Date.now();
  const previous = sessionHash(request);
  const created = transaction(() => {
    run("DELETE FROM node_sessions WHERE expires_at<=?", clock);
    if (previous) run("DELETE FROM node_sessions WHERE token_hash=?", previous);
    return run(
      `INSERT INTO node_sessions(token_hash,admin_id,expires_at)
       SELECT ?,u.id,? FROM admin_users u JOIN node_credentials c ON c.admin_id=u.id
       WHERE u.id=? AND u.active=1 AND c.password_hash=?`,
      tokenHash(token), clock + sessionSeconds * 1000, account.id, hash,
    );
  });
  if (!created.changes) return null;

  const cookie = authCookie(request);
  return cookie.name + "=" + token + "; Max-Age=" + sessionSeconds + "; " + cookie.flags;
}

export function signOut(request: Request) {
  const hash = sessionHash(request);
  if (hash) run("DELETE FROM node_sessions WHERE token_hash=?", hash);
  const cookie = authCookie(request);
  return cookie.name + "=; Max-Age=0; " + cookie.flags;
}
