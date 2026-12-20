import { hashAdminPassword } from "../src/adapters/out/admin/AdminAuthService";

let password = "";
for await (const chunk of process.stdin) password += String(chunk);
password = password.replace(/[\r\n]+$/, "");
if (password.length < 16)
  throw new Error("Admin password must contain at least 16 characters.");
process.stdout.write(`${await hashAdminPassword(password)}\n`);
