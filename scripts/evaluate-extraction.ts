import { readFile } from "node:fs/promises";
import { extractNeedFromText } from "../src/lib/ai";

type Category = "FOOD" | "CLOTHING" | "EDUCATION" | "MEDICAL" | "FUNDS" | "VOLUNTEER_TIME";
type Urgency = "HIGH" | "MEDIUM" | "LOW";
type GoldRow = { text: string; category: Category; quantity: number; city: string; locality: string | null; urgency: Urgency };
const categories: Category[] = ["FOOD", "CLOTHING", "EDUCATION", "MEDICAL", "FUNDS", "VOLUNTEER_TIME"];
const urgencies: Urgency[] = ["HIGH", "MEDIUM", "LOW"];

function classMetrics<T extends string>(expected: T[], actual: T[], labels: T[]) {
  const perClass = labels.map((label) => {
    const tp = expected.filter((value, i) => value === label && actual[i] === label).length;
    const fp = expected.filter((value, i) => value !== label && actual[i] === label).length;
    const fn = expected.filter((value, i) => value === label && actual[i] !== label).length;
    const precision = tp + fp ? tp / (tp + fp) : 0;
    const recall = tp + fn ? tp / (tp + fn) : 0;
    return { label, precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0, support: tp + fn };
  });
  const accuracy = expected.filter((value, i) => value === actual[i]).length / Math.max(1, expected.length);
  return {
    accuracy,
    macroPrecision: perClass.reduce((sum, row) => sum + row.precision, 0) / labels.length,
    macroRecall: perClass.reduce((sum, row) => sum + row.recall, 0) / labels.length,
    macroF1: perClass.reduce((sum, row) => sum + row.f1, 0) / labels.length,
    perClass,
  };
}

async function main() {
  const datasetPath = new URL("../data/evaluation/need-extraction-synthetic.jsonl", import.meta.url);
  const content = await readFile(datasetPath, "utf8");
  const rows = content.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as GoldRow);
  const predicted = rows.map((row) => extractNeedFromText(row.text));
  const report = {
    dataset: "Synthetic, hand-authored examples; not real NGO data",
    examples: rows.length,
    category: classMetrics(rows.map((r) => r.category), predicted.map((p) => p.category), categories),
    urgency: classMetrics(rows.map((r) => r.urgency), predicted.map((p) => p.urgency), urgencies),
    exactMatch: {
      quantity: rows.filter((row, i) => row.quantity === predicted[i].quantity).length / Math.max(1, rows.length),
      city: rows.filter((row, i) => row.city === predicted[i].location).length / Math.max(1, rows.length),
      locality: rows.filter((row, i) => row.locality === predicted[i].locality).length / Math.max(1, rows.length),
    },
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
