import { build } from "esbuild";
import { copyFileSync } from "node:fs";
await build({
  entryPoints: ["app.jsx"],
  outfile: "public/app.js",
  bundle: true,
  external: ["/pdf.mjs"],
  minify: true,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
for (const file of ["pdf", "pdf.worker"])
  copyFileSync(
    "node_modules/pdfjs-dist/build/" + file + ".min.mjs",
    "public/" + file + ".mjs",
  );
copyFileSync(
  "sample/Horizon_Heights_BuildGuard_Test_Data.xlsx",
  "public/sample.xlsx",
);
