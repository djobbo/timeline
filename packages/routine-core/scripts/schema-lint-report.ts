import { Schema } from "effect";
import { writeFileSync } from "node:fs";
import { LintReport } from "../src/LintReport.ts";

const document = Schema.toJsonSchemaDocument(LintReport);
writeFileSync("lint-report.schema.json", JSON.stringify(document, null, 2));
console.log("Wrote lint-report.schema.json");
