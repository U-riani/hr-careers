import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

export const databasePath = () => resolve(process.env.GTEX_DATA_DIR || "data", "gtex.sqlite");

const migrations = ["001_gtex.sql", "002_node_runtime.sql", "003_guest_tracking.sql", "004_candidate_accounts.sql", "005_test_applications.sql", "006_tracking_notification_queue.sql", "007_recruitment_notifications.sql", "008_candidate_notifications.sql","009_candidate_workspace.sql","010_interview_management.sql","011_recruiter_assignments.sql","012_notification_rules.sql"];
let connection: DatabaseSync | undefined;

export function inTransaction<T>(db: DatabaseSync, action: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = action();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function migrate(db: DatabaseSync) {
  inTransaction(db, () => {
    const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
    if (version > migrations.length) throw new Error("The database requires a newer application version.");

    // A restored D1 database has the same application tables and no local version marker.
    const restored = version === 0 && db.prepare(
      "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='settings'",
    ).get();
    const start = restored ? 1 : version;

    for (let index = start; index < migrations.length; index++) {
      db.exec(readFileSync(resolve("db", migrations[index]), "utf8"));
      db.exec("PRAGMA user_version = " + (index + 1));
    }
  });
}

export function database(): DatabaseSync {
  if (connection) return connection;
  const file = databasePath();
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON");
    migrate(db);
    connection = db;
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function sqlParameters(args: unknown[]): SQLInputValue[] {
  return args.map(value => {
    if (value === null || typeof value === "string" || typeof value === "number" ||
        typeof value === "bigint" || value instanceof Uint8Array) return value;
    if (typeof value === "boolean") return Number(value);
    throw new TypeError("Unsupported SQL parameter");
  });
}
