import { text } from "node:stream/consumers";
import { Writable } from "node:stream";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { loadBuilt } from "./load-built.mjs";

process.umask(0o077);
process.chdir(fileURLToPath(new URL("../", import.meta.url)));

try {
  const email = process.argv[2];
  if (!email) throw new Error("Usage: npm run admin:password -- email@example.com");

  let password;
  if (process.stdin.isTTY) {
    const hiddenOutput = new Writable({ write(_chunk, _encoding, done) { done(); } });
    const terminal = createInterface({ input: process.stdin, output: hiddenOutput, terminal: true });
    terminal.on("SIGINT", () => process.exit(130));
    try {
      process.stderr.write("New password: ");
      password = await terminal.question("");
      process.stderr.write("\nConfirm password: ");
      if (await terminal.question("") !== password) throw new Error("Passwords do not match.");
    } finally {
      terminal.close();
      process.stderr.write("\n");
    }
  } else {
    password = (await text(process.stdin)).replace(/\r?\n$/, "");
  }

  const app = await loadBuilt();
  await app.initialize();
  await app.setAdminPassword(email, password);
  console.log("HR password saved. Previous sessions for this account were closed.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
