// Reports the size of the desktop web bundle and fails when startup code grows
// past its budget. Run after `npm run build:tauri-web`.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

/** Gzipped KiB of the script that must load before anything is shown. */
const BUDGET = 260;

const dir = "dist-tauri/assets";
const files = readdirSync(dir).map((name) => {
  const data = readFileSync(`${dir}/${name}`);
  return { name, raw: data.length, gzip: gzipSync(data).length };
});
const kib = (bytes) => (bytes / 1024).toFixed(1);
const entry = files.find((f) => /^index-.*\.js$/.test(f.name));
const scripts = files.filter((f) => f.name.endsWith(".js"));
const total = scripts.reduce((sum, f) => sum + f.gzip, 0);
console.log(
  `::notice title=Bundle::startup JS ${kib(entry.raw)} KiB (${kib(entry.gzip)} gzip), ` +
    `all JS ${kib(total)} KiB gzip in ${scripts.length} files`,
);
if (entry.gzip > BUDGET * 1024) {
  console.error(`Startup script is over the ${BUDGET} KiB gzip budget.`);
  process.exit(1);
}
