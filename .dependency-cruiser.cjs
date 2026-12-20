/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "domain-is-pure",
      comment:
        "domain/ no puede importar application/, adapters/, librerías externas ni I/O.",
      severity: "error",
      from: { path: "^src/domain/" },
      to: {
        pathNot: "^src/domain/",
      },
    },
    {
      name: "application-only-imports-domain",
      comment:
        "application/ solo puede importar domain/ y sus propios módulos.",
      severity: "error",
      from: { path: "^src/application/" },
      to: {
        pathNot: "^src/(domain|application)/",
      },
    },
    {
      name: "no-adapter-to-adapter",
      comment:
        "Los adaptadores no deben acoplarse entre sí; se conectan solo en main.ts.",
      severity: "error",
      from: { path: "^src/adapters/([^/]+/[^/]+)/" },
      to: {
        path: "^src/adapters/([^/]+/[^/]+)/",
        pathNot: "^src/adapters/$1/",
      },
    },
    {
      name: "no-in-to-out-adapters",
      comment:
        "El adaptador HTTP no puede importar adaptadores de salida concretos.",
      severity: "error",
      from: { path: "^src/adapters/in/" },
      to: { path: "^src/adapters/out/" },
    },
    {
      name: "no-circular-dependencies",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    tsConfig: { fileName: "tsconfig.json" },
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
  },
};
