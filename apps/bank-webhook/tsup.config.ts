import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  target: "node20",
  clean: true,
  sourcemap: true,
  // Bundle everything, including @repo/db's raw TypeScript, so the runtime image
  // carries only the Prisma client rather than the whole workspace tree.
  noExternal: [/.*/],
  // Prisma's client is generated code backed by native query engines. Bundling
  // it breaks engine resolution, so it stays a real module on disk.
  external: ["@prisma/client", ".prisma/client"],
});
