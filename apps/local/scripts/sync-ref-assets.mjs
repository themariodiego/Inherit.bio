import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");
const outDir = path.resolve(here, "../public/ref");

mkdirSync(outDir, { recursive: true });
copyFileSync(
  path.join(repoRoot, "data/ref/chain/GRCh37_to_GRCh38.chain.gz"),
  path.join(outDir, "GRCh37_to_GRCh38.chain.gz"),
);
copyFileSync(
  path.join(repoRoot, "data/samples/synthetic_23andme.txt"),
  path.join(outDir, "synthetic_23andme.txt"),
);
console.log("Synced liftover chain and synthetic demo genome to apps/local/public/ref/");
