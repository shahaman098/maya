import fs from "node:fs";
import path from "node:path";
import { runChecks } from "@/lib/checks";

const root = path.resolve(process.cwd(), "..", "maya humaniser");
const rewritesPath = path.join(root, "work", "rewrites.json");
const outPath = path.join(root, "work", "maya-checks.json");

const rows = JSON.parse(fs.readFileSync(rewritesPath, "utf8")) as Array<{
  idx: number;
  draft: string;
  output: string;
}>;

const results = rows.map((row) => {
  const checks = runChecks({ draft: row.draft, output: row.output });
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

fs.writeFileSync(outPath, JSON.stringify(results, null, 1));
console.log(`wrote ${results.length} rows -> ${outPath}`);
