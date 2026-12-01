import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function netlifyRedirects(apiOrigin) {
  const spa = "/* /index.html 200\n";
  if (apiOrigin === undefined || apiOrigin === "") return spa;

  const url = URL.parse(apiOrigin);
  if (!url || url.protocol !== "https:" ||
      (apiOrigin !== url.origin && apiOrigin !== url.origin + "/")) {
    throw new Error("OPSFORGE_API_ORIGIN must be an HTTPS origin without a path, query, fragment, or credentials.");
  }
  return `/api/* ${url.origin}/api/:splat 200!\n${spa}`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await writeFile(new URL("../../artifacts/opsforge/dist/public/_redirects", import.meta.url),
    netlifyRedirects(process.env.OPSFORGE_API_ORIGIN));
}
