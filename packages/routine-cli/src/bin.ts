#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { stdin } from "node:process";
import { runLintString } from "routine-lint";
import type { LintOptions } from "routine-core";
import {
  exitCodeForReport,
  formatReport,
  parseApparatus,
  parseLevel,
  type CliOptions,
} from "./index.ts";

const readStdin = (): Promise<string> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stdin.on("data", (chunk: Buffer) => chunks.push(chunk));
    stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    stdin.on("error", reject);
  });

const parseArgs = (argv: string[]): { options: CliOptions; file?: string; strict: boolean } => {
  let apparatus = "FX";
  let level = "senior";
  let json = false;
  let file: string | undefined;
  let vaultCount: 1 | 2 | undefined;
  let strict = false;

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i]!;
    switch (arg) {
      case "--apparatus":
        apparatus = argv[++i] ?? apparatus;
        break;
      case "--level":
        level = argv[++i] ?? level;
        break;
      case "--json":
        json = true;
        break;
      case "--file":
        file = argv[++i];
        break;
      case "--vault-count":
        vaultCount = Number(argv[++i]) as 1 | 2;
        break;
      case "--strict":
        strict = true;
        break;
      default:
        if (!arg.startsWith("-")) file = arg;
    }
  }

  return {
    options: {
      apparatus: parseApparatus(apparatus),
      level: parseLevel(level),
      json,
      ...(vaultCount !== undefined ? { vaultCount } : {}),
    },
    file,
    strict,
  };
};

const main = async () => {
  const { options, file, strict } = parseArgs(process.argv);
  let source: string;

  if (file) {
    source = await readFile(file, "utf-8");
  } else if (!stdin.isTTY) {
    source = await readStdin();
  } else {
    console.error("Usage: routine-lint --apparatus FX --level senior [routine.txt]");
    process.exit(1);
  }

  const lintOptions: LintOptions = {
    apparatus: options.apparatus,
    level: options.level,
    cycle: "2025-2028",
    ...(options.vaultCount !== undefined ? { vaultCount: options.vaultCount } : {}),
  };

  try {
    const report = await runLintString(source.trim(), lintOptions);

    if (options.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatReport(report));
    }
    process.exit(exitCodeForReport(report, strict));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
};

void main();
