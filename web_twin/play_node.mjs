#!/usr/bin/env node
/**
 * Cross-platform zero-dependency Node.js server & PC game launcher for GTA Kathmandu (web_twin).
 * - Automatically installs `three` inside web_twin/ if node_modules/three is missing.
 * - Serves static assets with no-cache headers, MIME types, /_diag, /_radio_discover, and /_radio_proxy.
 * - Opens http://127.0.0.1:<port>/ in the PC's default browser when --open is passed.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";

const WEB_DIR = path.dirname(fileURLToPath(import.meta.url));
const THREE_CHECK = path.join(WEB_DIR, "node_modules", "three", "build", "three.module.js");

if (!fs.existsSync(THREE_CHECK)) {
  console.log("[GTA Kathmandu] Installing runtime dependency (three)...");
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const res = spawnSync(npmCmd, ["install", "--omit=dev", "--no-audit", "--no-fund"], {
    cwd: WEB_DIR,
    stdio: "inherit",
  });
  if (res.status !== 0) {
    console.error("[GTA Kathmandu] Failed to install `three`. Run `cd web_twin && npm install --omit=dev`.");
    process.exit(1);
  }
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".ttf": "font/ttf",
  ".hdr": "application/octet-stream",
};

const args = new Set(process.argv.slice(2));
const openBrowser = args.has("--open");
const portArg = process.argv.find((a) => a.startsWith("--port="));
const preferredPort = portArg ? Number(portArg.split("=")[1]) : 4173;
const host = "127.0.0.1";

function findFreePort(startPort) {
  return new Promise((resolve) => {
    const tryNext = (p) => {
      const srv = net.createServer();
      srv.once("error", () => tryNext(p + 1));
      srv.once("listening", () => {
        srv.close(() => resolve(p));
      });
      srv.listen(p, host);
    };
    tryNext(startPort);
  });
}

function launchDefaultBrowser(url) {
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {}
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || "/", `http://${host}`);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method === "POST" && reqUrl.pathname === "/_diag") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end('{"ok":true}');
    return;
  }

  if (reqUrl.pathname === "/_radio_discover") {
    const servers = [
      "https://de1.api.radio-browser.info",
      "https://nl1.api.radio-browser.info",
      "https://fi1.api.radio-browser.info",
    ];
    for (const base of servers) {
      try {
        const resp = await fetch(
          `${base}/json/stations/bycountrycodeexact/NP?hidebroken=true&order=clickcount&reverse=true&limit=120`,
          { headers: { "User-Agent": "GTAKathmandu/1.0" }, signal: AbortSignal.timeout(8000) }
        );
        if (resp.ok) {
          const buf = Buffer.from(await resp.arrayBuffer());
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(buf);
          return;
        }
      } catch {}
    }
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end("[]");
    return;
  }

  if (reqUrl.pathname === "/_radio_proxy") {
    const target = reqUrl.searchParams.get("url") || "";
    if (!target.startsWith("http://") && !target.startsWith("https://")) {
      res.writeHead(400);
      res.end("Invalid stream URL");
      return;
    }
    try {
      const upstream = await fetch(target, {
        headers: { "User-Agent": "GTAKathmandu/1.0" },
        signal: AbortSignal.timeout(8000),
      });
      res.writeHead(upstream.status || 200, {
        "Content-Type": upstream.headers.get("content-type") || "audio/mpeg",
      });
      if (!upstream.body) {
        res.end();
        return;
      }
      const reader = upstream.body.getReader();
      req.on("close", () => reader.cancel().catch(() => {}));
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
      }
      res.end();
    } catch {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    }
    return;
  }

  let relPath = decodeURIComponent(reqUrl.pathname);
  if (relPath === "/") relPath = "/index.html";
  const safePath = path.normalize(path.join(WEB_DIR, relPath));
  if (!safePath.startsWith(WEB_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  let targetFile = safePath;
  if (fs.existsSync(targetFile) && fs.statSync(targetFile).isDirectory()) {
    targetFile = path.join(targetFile, "index.html");
  }
  if (!fs.existsSync(targetFile)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(targetFile).pipe(res);
});

const port = await findFreePort(Number.isFinite(preferredPort) ? preferredPort : 4173);
server.listen(port, host, () => {
  const url = `http://${host}:${port}/`;
  console.log(`\n  GTA Kathmandu is running at: ${url}`);
  console.log("  Press Ctrl+C to stop the game server.\n");
  if (openBrowser) launchDefaultBrowser(url);
});
