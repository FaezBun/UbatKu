// Diagnostic: compile app/globals.css with the repo's Tailwind 4.3.3 pipeline
// (read-only; prints whether the appended home-scroll rules survive).
const fs = require("fs");
const path = require("path");

(async () => {
  const { compile } = require("@tailwindcss/node");
  const base = process.cwd();
  const css = fs.readFileSync(path.join(base, "app/globals.css"), "utf8");
  const compiler = await compile(css, {
    base,
    onDependency() {},
    shouldReorder: () => false,
  });
  const out = compiler.build([
    path.join(base, "app/page.tsx"),
    path.join(base, "app/kalendar/kalendar-client.tsx"),
    path.join(base, "app/scan/scan-client.tsx"),
    path.join(base, "components/streak-badge.tsx"),
  ]);
  console.log("compiled length:", out.length);
  for (const m of [
    "home-scroll-page",
    "scrollbar-color",
    "grainient",
    "jadual-ledger",
    "1fr auto 1fr",
  ]) {
    console.log(m, "=>", out.includes(m));
  }
  const i = out.indexOf("home-scroll-page");
  if (i >= 0) console.log(out.slice(i - 120, i + 400));
})().catch((e) => {
  console.error("FAILED:", e.message);
  process.exit(1);
});
