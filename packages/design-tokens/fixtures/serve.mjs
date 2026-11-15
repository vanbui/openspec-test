import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const files = new Map([
  ["/themes.html", [new URL("./themes.html", import.meta.url), "text/html; charset=utf-8"]],
  ["/bproton.css", [new URL("../bproton.css", import.meta.url), "text/css; charset=utf-8"]],
  ["/edbright.css", [new URL("../edbright.css", import.meta.url), "text/css; charset=utf-8"]],
]);

const server = createServer(async (request, response) => {
  // Match the raw target: no decoding, normalization, directory walking or redirects.
  const file = files.get(request.url ?? "");
  if (!file || request.method !== "GET") {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file[0]);
    response.writeHead(200, {
      "Content-Type": file[1],
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    }).end(body);
  } catch {
    response.writeHead(500).end();
  }
});
server.listen(3419, "127.0.0.1");
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close());
}
