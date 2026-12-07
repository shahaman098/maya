import fs from "node:fs";
import path from "node:path";
import { executeRewrite } from "@/lib/rewrite";

const root = path.resolve(process.cwd(), "..", "maya humaniser", "work");
const targetsPath = path.join(root, "targets.json");
const outPath = path.join(root, "maya-engine-humaniser.json");

interface Row {
  idx: number;
  draft: string;
  output: string;
  score: number;
  critical: boolean;
  tells: number;
}

async function main(): Promise<void> {
  const targets = JSON.parse(fs.readFileSync(targetsPath, "utf8")) as Array<{
    idx: number;
    draft: string;
  }>;

  let results: Row[] = [];
  if (fs.existsSync(outPath)) {
    results = JSON.parse(fs.readFileSync(outPath, "utf8")) as Row[];
  }
  const done = new Set(results.map((row) => row.idx));
  const only = process.env.ONLY
    ? new Set(process.env.ONLY.split(",").map((value) => Number(value.trim())))
    : null;

  for (const target of targets) {
    if (done.has(target.idx)) continue;
    if (only && !only.has(target.idx)) continue;
    const started = Date.now();
    const result = await executeRewrite(
      {
        draft: target.draft,
        genre: "essay",
        audience: "academic",
        lengthMode: "same",
        intent: "preserve",
      },
      "baseline",
      { repair: false },
    );
    results.push({
      idx: target.idx,
      draft: target.draft,
      output: result.output,
      score: result.checks.score,
      critical: result.checks.facts.critical,
      tells: result.checks.tells.length,
    });
    fs.writeFileSync(outPath, JSON.stringify(results, null, 1));
    console.log(
      target.idx,
      `${Math.round((Date.now() - started) / 1000)}s`,
      `score=${result.checks.score}`,
      `critical=${result.checks.facts.critical}`,
      `tells=${result.checks.tells.length}`,
    );
  }

  console.log("done", results.length, "/", targets.length);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
