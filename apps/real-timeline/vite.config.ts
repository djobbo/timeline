import { foldkit } from "@foldkit/vite-plugin";
import { defineConfig } from "vite-plus";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [tailwindcss(), foldkit()],
  optimizeDeps: {
    entries: ["src/entry.ts"],
  },
  test: {
    environment: "happy-dom",
  },
  lint: {
    options: { typeAware: true, typeCheck: true },
  },
  fmt: {},
});
