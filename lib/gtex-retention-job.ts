import { getSettings, one, rows, transaction, run, now, uid } from "./gtex-db";

export function dailyRetentionJob() {
  return transaction(() => {
    // Expired authentication data must be removed even when application retention is disabled.
    const timestamp = Date.now();
    run("DELETE FROM rate_limits WHERE window_start<?", Math.floor(timestamp / 3_600_000) - 24);
    run("DELETE FROM node_sessions WHERE expires_at<=?", timestamp);
    run("DELETE FROM candidate_account_sessions WHERE expires_at<=?", timestamp);
    run("DELETE FROM guest_contact_challenges WHERE expires_at<=?", timestamp);
    run("DELETE FROM guest_access_tokens WHERE expires_at<=?", timestamp);
    run("DELETE FROM guest_access_sessions WHERE expires_at<=?", timestamp);
    const settings = getSettings();
    if (settings.retention_auto !== "1") return { deleted: 0, enabled: false };

    const day = new Date(Date.now() + 4 * 3_600_000).toISOString().slice(0, 10);
    const claimed = one(
      `INSERT INTO settings(key,value) VALUES('retention_last_run',?)
       ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE settings.value<>excluded.value
       RETURNING value`, day,
    );
    if (!claimed) return { deleted: 0, enabled: true };

    const days = Math.max(30, Math.min(3650, Number(settings.retention_days) || 365));
    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString();
    const due = rows<{ id: string; candidate_id: string }>(
      "SELECT id,candidate_id FROM applications WHERE applied_at<? ORDER BY applied_at LIMIT 50", cutoff,
    );
    for (const application of due) {
      run("DELETE FROM applications WHERE id=?", application.id);
      run(
        "DELETE FROM candidates WHERE id=? AND NOT EXISTS(SELECT 1 FROM applications WHERE candidate_id=?)",
        application.candidate_id, application.candidate_id,
      );
      run(
        "INSERT INTO audit_logs(id,actor_id,actor_name,action,entity,entity_id,details,created_at) VALUES (?,?,?,?,?,?,?,?)",
        uid(), "system-retention", "შენახვის ვადის პროცედურა", "delete", "application", application.id, "retention", now(),
      );
    }

    return { deleted: due.length, enabled: true };
  });
}
