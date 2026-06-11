import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {},
  test: {
    include: ["packages/**/tests/**/*.test.ts", "apps/**/tests/**/*.test.ts"],
    environment: "happy-dom",
  },
  resolve: {
    dedupe: ["effect", "routine-core", "cop-data", "routine-lint", "routine-cli", "utils"],
    alias: {
      "routine-core": path.join(root, "packages/routine-core/src/index.ts"),
      "cop-data": path.join(root, "packages/cop-data/src/index.ts"),
      "routine-lint": path.join(root, "packages/routine-lint/src/index.ts"),
      "routine-cli": path.join(root, "packages/routine-cli/src/index.ts"),
      utils: path.join(root, "packages/utils/src/index.ts"),
    },
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  run: {
    cache: true,
  },
});
