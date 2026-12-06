import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(".");
const files = [];
const walk = (directory) => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(fullPath);
    else if (entry.isFile() && entry.name.endsWith(".js")) files.push(fullPath);
  }
};
walk(root);
let failures = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    failures += 1;
    process.stderr.write(`FAIL ${path.relative(root, file)}\n${result.stderr || result.stdout}`);
  } else {
    process.stdout.write(`PASS ${path.relative(root, file)}\n`);
  }
}
process.stdout.write(`\nChecked ${files.length} JavaScript files. Failures: ${failures}.\n`);
process.exitCode = failures ? 1 : 0;
