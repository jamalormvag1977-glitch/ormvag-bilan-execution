/* Génère public/data/initial-data.json à partir du fichier Excel source.
   Usage : npx tsx scripts/extract.ts "<chemin du xlsx>" */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseWorkbook } from "../src/lib/parser";
import type { Datasets } from "../src/lib/types";

const input = process.argv[2] ?? "/home/z/my-project/upload/Situation_execution_marches_2020_2025 FINALExxlsx.xlsx";
const buf = readFileSync(input);
const res = parseWorkbook(buf);

if (res.errors.length) console.error("ERREURS:", res.errors);
for (const r of res.reports) {
  const sum = res.years[r.year].reduce(
    (acc, row) => {
      acc.cp += row.cpTotal ?? 0;
      acc.eng += row.engTotal ?? 0;
      acc.ord += row.ordonTotal ?? 0;
      acc.pay += row.payTotal ?? 0;
      return acc;
    },
    { cp: 0, eng: 0, ord: 0, pay: 0 }
  );
  console.log(
    `${r.year}: ${String(r.rowCount).padStart(3)} lignes | CP=${sum.cp.toFixed(2)} | ENG=${sum.eng.toFixed(2)} | ORD=${sum.ord.toFixed(2)} | PAY=${sum.pay.toFixed(2)}${r.warnings.length ? " | warn: " + r.warnings.join(" ; ") : ""}`
  );
}

const out: Datasets & { generatedFrom: string; generatedAt: string } = {
  years: res.years,
  generatedFrom: input.split("/").pop() || "Situation_execution_marches_2020_2025.xlsx",
  generatedAt: new Date().toISOString(),
};
writeFileSync(resolve(process.cwd(), "public/data/initial-data.json"), JSON.stringify(out));
console.log("\nOK -> public/data/initial-data.json");
