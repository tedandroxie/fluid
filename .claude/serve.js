// Local preview only: node .claude/serve.js
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };
http.createServer((req, res) => {
  let file;
  try { file = path.join(root, decodeURIComponent(req.url.split("?")[0])); } catch { res.writeHead(400).end(); return; }
  if (file.endsWith(path.sep)) file += "index.html";
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end("Not found"); return; }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" }).end(data);
  });
}).listen(4173, "127.0.0.1");
