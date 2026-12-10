// Builds the hub's web client for standalone (non-Muse) use.
//
// The app source in ../client is written against the Muse SDK. Two
// small shims make it build anywhere Bun runs:
//
//   "@hatch/space-sdk/client" -> ./shim-client.ts (fetch-based actions)
//   "@hatch/space-sdk/fields" -> ./shim-fields.ts (runtime field props;
//                                 the SDK version is a build-time macro,
//                                 so its import is rewritten in App.tsx)
//
// Output lands in ./dist, which server.ts serves.

import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
// @ts-ignore - provided by the local package's devDependencies
import tailwindPlugin from "bun-plugin-tailwind";

const here = import.meta.dir;
const clientDir = join(here, "..", "client");
const outdir = join(here, "dist");

const shimPlugin: Bun.BunPlugin = {
  name: "standalone-shims",
  setup(build) {
    build.onResolve({ filter: /^@hatch\/space-sdk\/client$/ }, () => ({
      path: join(here, "shim-client.ts"),
    }));
    build.onLoad({ filter: /App\.tsx$/ }, async (args) => {
      let contents = await Bun.file(args.path).text();
      contents = contents.replace(
        /from\s+"@hatch\/space-sdk\/fields"\s+with\s*\{\s*type:\s*"macro"\s*\}/,
        `from ${JSON.stringify(join(here, "shim-fields.ts"))}`,
      );
      return { contents, loader: "tsx" };
    });
  },
};

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

const result = await Bun.build({
  entrypoints: [join(clientDir, "src", "main.tsx")],
  outdir,
  target: "browser",
  minify: true,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [tailwindPlugin, shimPlugin],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

// The Muse shell's index.html loads ./src/main.tsx directly; the
// standalone page loads the bundled output instead.
const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <link rel="icon" href="data:," />
    <title>Job Search Hub</title>
    <link rel="stylesheet" href="./main.css" />
  </head>
  <body>
    <div data-generated-space-root=""></div>
    <script src="./main.js" type="module"></script>
  </body>
</html>
`;
await Bun.write(join(outdir, "index.html"), html);
console.log(`Built standalone client into ${outdir}`);
