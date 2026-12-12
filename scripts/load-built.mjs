import { existsSync } from "node:fs";

export async function loadBuilt() {
  const entry = new URL("../dist/server/application.js", import.meta.url);
  if (!existsSync(entry)) throw new Error("Run npm run build first.");
  return import(entry.href);
}
