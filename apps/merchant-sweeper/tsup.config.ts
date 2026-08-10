import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  target: "node20",
  clean: true,
  sourcemap: true,
  // @repo/db ships raw TypeScript and must be compiled in; @prisma/client stays
  // external because of its generated code and native engines.
  noExternal: ["@repo/db"],
});
