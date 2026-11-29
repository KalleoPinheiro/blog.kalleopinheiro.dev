import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOTS = ["src", "scripts", "e2e"];
const EXTRA = ["package.json", "next.config.ts", ".github/workflows/ci.yml"];

const FORBIDDEN = [
  "drizzle",
  "supabase",
  "DATABASE_URL",
  "web-push",
  "@anthropic-ai",
  "claude-agent-sdk",
  'from "pg"',
  "from 'pg'",
  "src/modules/cms",
  "src/modules/curation",
];

function filesUnder(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next") continue;
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) found.push(...filesUnder(full));
    else if (/\.(ts|tsx|js|mjs|json|yml|yaml)$/.test(entry)) found.push(full);
  }
  return found;
}

describe("Dado o código que ainda roda", () => {
  it("Deve não referenciar banco, CMS, curadoria nem variáveis obrigatórias", () => {
    const files = [
      ...ROOTS.flatMap((root) => filesUnder(path.join(process.cwd(), root))),
      ...EXTRA.map((file) => path.join(process.cwd(), file)),
    ];
    const hits: string[] = [];

    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const token of FORBIDDEN) {
        if (text.includes(token)) {
          hits.push(`${path.relative(process.cwd(), file)}: ${token}`);
        }
      }
    }

    const srcHits = filesUnder(path.join(process.cwd(), "src")).flatMap(
      (file) => {
        const text = readFileSync(file, "utf8");
        return text.includes("/api/routines")
          ? [`${path.relative(process.cwd(), file)}: /api/routines`]
          : [];
      },
    );

    expect([...hits, ...srcHits]).toEqual([]);
  });
});
