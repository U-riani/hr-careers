import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { databasePath, inTransaction, migrate } from "../server/sqlite.ts";

process.umask(0o077);

function importBackup(sqlFile, cvDir) {
  const destination = databasePath();
  if (existsSync(destination)) throw new Error("Use an empty GTEX_DATA_DIR. The database already exists.");
  const migration = readFileSync(new URL("../db/001_gtex.sql", import.meta.url), "utf8");
  const required = Array.from(migration.matchAll(/CREATE TABLE `([a-z_]+)`/g), match => match[1]);
  if (!required.length) throw new Error("The schema migration is missing.");

  mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(join(dirname(destination), ".import-"));
  const stagedFile = join(staging, "gtex.sqlite");

  try {
    const db = new DatabaseSync(stagedFile, { enableForeignKeyConstraints: false });
    let fileCount;
    try {
      db.exec(readFileSync(sqlFile, "utf8"));
      const tables = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(row => row.name));
      if (required.some(table => !tables.has(table)) || !db.prepare("SELECT 1 FROM settings WHERE key='seed_initialized'").get()) {
        throw new Error("Use a complete GTEX D1 SQL backup containing both schema and data.");
      }
      db.exec("PRAGMA foreign_keys=ON");
      if (db.prepare("PRAGMA foreign_key_check").get()) throw new Error("The backup contains invalid references.");
      migrate(db);

      const files = db.prepare("SELECT storage_key,size FROM candidate_files").all();
      const root = cvDir && realpathSync(cvDir);
      if (files.length && !root) throw new Error("Provide the directory containing the exported CV files.");

      inTransaction(db, () => {
        const store = db.prepare("INSERT INTO node_cv_files(storage_key,content) VALUES (?,?)");
        for (const { storage_key: key, size } of files) {
          if (!/^cv\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/i.test(key)) throw new Error("Unexpected CV storage key in the backup.");
          const path = resolve(root, key);
          if (!existsSync(path)) throw new Error("A CV listed in the database backup is missing.");
          const physicalPath = realpathSync(path);
          const fromRoot = relative(root, physicalPath);
          if (!fromRoot || fromRoot.startsWith("..") || isAbsolute(fromRoot)) throw new Error("Invalid CV export path.");
          const stat = statSync(physicalPath);
          if (!stat.isFile() || stat.size !== size || stat.size > 5 * 1024 * 1024) {
            throw new Error("A CV file differs from the database backup.");
          }
          store.run(key, readFileSync(physicalPath));
        }
      });
      db.exec("PRAGMA journal_mode=DELETE");
      fileCount = files.length;
    } finally {
      db.close();
    }

    linkSync(stagedFile, destination);
    console.log("GTEX database restored with " + fileCount + " CV files.");
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

try {
  const [sqlFile, cvDir] = process.argv.slice(2);
  if (!sqlFile) throw new Error("Usage: npm run db:import -- gtex-d1-export.sql [r2-export-directory]");
  importBackup(sqlFile, cvDir);
} catch (error) {
  console.error(error.code?.startsWith("ERR_SQLITE") ? "Could not read or validate the D1 SQL backup." : error.message);
  process.exitCode = 1;
}
