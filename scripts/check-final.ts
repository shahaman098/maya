import fs from "node:fs";
import path from "node:path";
import { runChecks } from "@/lib/checks";

const root = path.resolve(
  process.env.WORK_DIR || path.join(process.cwd(), "..", "maya humaniser", "work"),
);
const targets = JSON.parse(
  fs.readFileSync(path.join(root, "targets.json"), "utf8"),
) as Array<{ idx: number; draft: string }>;
const sourceName = process.env.SOURCE_JSON || "final.json";
const outName = process.env.OUT_JSON || "final-checks.json";
const finals = JSON.parse(
  fs.readFileSync(path.join(root, sourceName), "utf8"),
) as Record<string, string>;

const results = targets
  .filter((row) => typeof finals[String(row.idx)] === "string")
  .map((row) => {
  const output = finals[String(row.idx)];
  const checks = runChecks({ draft: row.draft, output });
  return {
    idx: row.idx,
    score: checks.score,
    verdict: checks.verdict,
    facts: checks.facts,
    tells: checks.tells.map((tell) => ({
      id: tell.id,
      severity: tell.severity,
      count: tell.count,
    })),
    rhythm: checks.rhythm,
    lengthRatio: checks.lengthRatio,
    notes: checks.notes,
  };
});

fs.writeFileSync(
  path.join(root, outName),
  JSON.stringify(results, null, 1),
);

const critical = results.filter((r) => r.facts.critical);
console.log(`checked ${results.length}; critical facts: ${critical.length}`);
for (const row of critical) {
  console.log(row.idx, JSON.stringify(row.facts));
}
const low = results.filter((r) => r.score < 85);
console.log(`score<85: ${low.map((r) => `${r.idx}:${r.score}`).join(", ")}`);
