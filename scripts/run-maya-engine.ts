// Step 1 of the humaniser pipeline: run the Maya voice rewrite over targets.json.
// WORK_DIR   folder holding targets.json (default ../maya humaniser/work)
// OUT_JSON   output file name inside WORK_DIR (default pipeline/engine.json)
// ONLY       comma-separated idx list to limit the run
// FORCE=1    redo rows already saved
import fs from "node:fs";
import path from "node:path";
import { executeRewrite } from "@/lib/rewrite";

const root = path.resolve(
  process.env.WORK_DIR || path.join(process.cwd(), "..", "maya humaniser", "work"),
);
const targetsPath = path.join(root, process.env.TARGETS_JSON || "targets.json");
const outPath = path.join(root, process.env.OUT_JSON || "pipeline/engine.json");

interface Row {
  idx: number;
  draft: string;
  output: string;
  score: number;
  critical: boolean;
  tells: number;
  ratio: number;
  warnings: string[];
  seconds: number;
}

// Ollama sometimes drops a runner mid-request (HTTP 500 "unexpected EOF").
async function withRetry<T>(run: () => Promise<T>, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (attempt >= tries || (status !== undefined && status < 500)) throw error;
      console.log(`  retry ${attempt}: ${(error as Error).message}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

async function main(): Promise<void> {
  const targets = JSON.parse(fs.readFileSync(targetsPath, "utf8")) as Array<{
    idx: number;
    draft: string;
  }>;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const saved = new Map<number, Row>();
  if (fs.existsSync(outPath) && process.env.FORCE !== "1") {
    for (const row of JSON.parse(fs.readFileSync(outPath, "utf8")) as Row[]) {
      saved.set(row.idx, row);
    }
  }
  const only = process.env.ONLY
    ? new Set(process.env.ONLY.split(",").map((value) => Number(value.trim())))
    : null;
  const pending = targets.filter(
    (t) => !saved.has(t.idx) && (!only || only.has(t.idx)),
  );
  console.log(`engine: ${pending.length} pending -> ${outPath}`);

  let warned = false;
  for (const [pos, target] of pending.entries()) {
    const started = Date.now();
    const result = await withRetry(() =>
      executeRewrite(
        {
          draft: target.draft,
          genre: "essay",
          audience: "academic",
          lengthMode: "same",
          intent: "preserve",
        },
        "voice",
        { repair: true },
      ),
    );
    const warnings = result.prepared.warning ? [result.prepared.warning] : [];
    if (!warned && warnings.length) {
      console.log(`  note: ${warnings.join(" | ")}`);
      warned = true;
    }
    const row: Row = {
      idx: target.idx,
      draft: target.draft,
      output: result.output,
      score: result.checks.score,
      critical: result.checks.facts.critical,
      tells: result.checks.tells.length,
      ratio: Number(
        (
          result.output.split(/\s+/).length /
          Math.max(1, target.draft.split(/\s+/).length)
        ).toFixed(3),
      ),
      warnings,
      seconds: Math.round((Date.now() - started) / 100) / 10,
    };
    saved.set(target.idx, row);
    const ordered = [...saved.values()].sort((a, b) => a.idx - b.idx);
    fs.writeFileSync(outPath, JSON.stringify(ordered, null, 1));
    console.log(
      `[${pos + 1}/${pending.length}] ${row.idx} ${row.seconds}s score=${row.score} critical=${row.critical} tells=${row.tells} ratio=${row.ratio}`,
    );
  }
  console.log("engine done", saved.size, "/", targets.length);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
