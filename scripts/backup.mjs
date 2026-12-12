// Online SQLite backup, including CV blobs. Store backups outside the repository.
import { DatabaseSync, backup } from "node:sqlite";
import { mkdir, open, unlink } from "node:fs/promises";
import { dirname, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

process.umask(0o077);
const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const source = resolve(process.env.GTEX_DATA_DIR || "data", "gtex.sqlite");
const target = process.argv[2] ? resolve(process.argv[2]) : null;
const fromRoot = target && relative(root, target);
if (!target || !target.endsWith(".sqlite") || !fromRoot ||
    (!isAbsolute(fromRoot) && fromRoot !== ".." && !fromRoot.startsWith(".." + (process.platform === "win32" ? "\\" : "/")))) {
  throw new Error("Usage: npm run db:backup -- <absolute-or-relative-path-outside-repo.sqlite>");
}
const db = new DatabaseSync(source, { readOnly: true });
let reserved = false;
try {
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  const handle = await open(target, "wx", 0o600);
  reserved = true;
  await handle.close();
  await backup(db, target);
  const copy = new DatabaseSync(target, { readOnly: true });
  try {
    const result = copy.prepare("PRAGMA quick_check").all();
    if (result.length !== 1 || result[0].quick_check !== "ok") throw new Error("Backup integrity check failed");
  } finally { copy.close(); }
  console.log("SQLite backup created and checked: " + target);
} catch (error) {
  if (reserved) await unlink(target).catch(() => {});
  throw error;
} finally { db.close(); }
