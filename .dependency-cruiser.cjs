/** Architecture guard. Do not weaken these rules to make a change pass. */
module.exports = {
  forbidden: [
    {
      name: "core-imports-only-zod",
      comment: "packages/core may depend only on zod (tests may also use vitest and fast-check).",
      severity: "error",
      from: { path: "^packages/core/src", pathNot: "\\.test\\.ts$" },
      to: {
        dependencyTypes: ["npm", "npm-dev", "npm-optional", "npm-peer", "npm-unknown", "core"],
        pathNot: "node_modules/zod/",
      },
    },
    {
      name: "core-tests-limited-deps",
      comment: "Core tests may use vitest and fast-check only.",
      severity: "error",
      from: { path: "^packages/core/src/.*\\.test\\.ts$" },
      to: {
        dependencyTypes: ["npm", "npm-dev", "npm-optional", "npm-peer", "npm-unknown", "core"],
        pathNot: "node_modules/(zod|vitest|fast-check|@vitest|pure-rand)/",
      },
    },
    {
      name: "core-no-kit-no-apps",
      severity: "error",
      from: { path: "^packages/core" },
      to: { path: "^(packages/(?!core)|apps/)" },
    },
    {
      name: "kit-no-apps",
      severity: "error",
      from: { path: "^packages/(?!core)" },
      to: { path: "^apps/" },
    },
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "types", "default"] },
  },
};
