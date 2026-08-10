import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  target: "node20",
  clean: true,
  sourcemap: true,
  // Bundle every dependency so the runtime image needs no node_modules at all.
  // The dummy bank has no Prisma dependency, so nothing has to stay external.
  noExternal: [/.*/],
});
