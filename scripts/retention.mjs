import { fileURLToPath } from "node:url";
import { loadBuilt } from "./load-built.mjs";

process.umask(0o077);
process.chdir(fileURLToPath(new URL("../", import.meta.url)));

const app = await loadBuilt();
await app.initialize();
const { enabled, deleted } = app.dailyRetentionJob();
console.log(JSON.stringify({ enabled, deleted }));
