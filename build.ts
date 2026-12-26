import tailwind from "bun-plugin-tailwind";
import { cp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const outdir = path.join(process.cwd(), "dist");
await rm(outdir, { recursive: true, force: true });

const entrypoints = [...new Bun.Glob("src/**/*.html").scanSync()];
const result = await Bun.build({
  entrypoints,
  outdir,
  plugins: [tailwind],
  minify: true,
  target: "browser",
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
});

// Apply the policy to the published files without affecting development HMR.
const policy = [
  "default-src 'none'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "connect-src https://cloudflareinsights.com https://api.github.com/users/gabecodez/repos",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

for (const output of result.outputs.filter((file) => path.extname(file.path) === ".html")) {
  const html = await output.text();
  const charset = '<meta charset="UTF-8" />';
  if (!html.includes(charset)) {
    throw new Error(`Cannot place the security policy before resources in ${output.path}`);
  }
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;
  const analytics = `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"7c8504e02d264cdc9cf9ebe1103c525c"}'></script>`;
  await Bun.write(output.path, html.replace(charset, charset + "\n    " + meta).replace("</body>", analytics + "</body>"));
}

const publicDir = path.join(process.cwd(), "public");
if (existsSync(publicDir)) {
  await cp(publicDir, outdir, { recursive: true });
}

for (const output of result.outputs) {
  console.log(
    ` ${path.relative(process.cwd(), output.path)}  ${(output.size / 1024).toFixed(1)} KB`,
  );
}
