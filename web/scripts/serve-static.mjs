import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const root = normalize(join(process.cwd(), "out"));
const port = Number(process.argv[2] ?? process.env.PORT ?? 3101);
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const types = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

createServer((request, response) => {
  let pathname = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
  if (basePath && pathname.startsWith(basePath)) pathname = pathname.slice(basePath.length) || "/";

  let filePath = normalize(join(root, pathname));
  if (!filePath.startsWith(root)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  if (existsSync(filePath) && statSync(filePath).isDirectory()) filePath = join(filePath, "index.html");
  if (!existsSync(filePath)) filePath = join(root, "404.html");

  const ext = extname(filePath);
  response.setHeader("Content-Type", types[ext] ?? "application/octet-stream");
  response.setHeader("Cache-Control", ext === ".html" ? "no-cache" : "public, max-age=31536000, immutable");
  createReadStream(filePath).pipe(response);
}).listen(port, () => {
  console.log(`Static WorkLog: http://localhost:${port}${basePath}/`);
});
