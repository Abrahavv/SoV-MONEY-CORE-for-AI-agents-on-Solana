import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import runHandler from './api/run.js';
import jupiterQuoteHandler from './api/jupiter-quote.js';
import jupiterSwapHandler from './api/jupiter-swap.js';
import cardSvgHandler from './api/card.svg.js';
import mcpHandler from './api/mcp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const SKILL_PATH = path.join(__dirname, 'skill', 'SKILL.md');
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

async function serveStatic(req, reqPath, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end('Method Not Allowed');
    return;
  }

  let decoded;
  try {
    decoded = decodeURIComponent(reqPath === '/' ? '/index.html' : reqPath);
  } catch {
    res.statusCode = 400;
    res.end('Bad Request');
    return;
  }

  if (decoded.includes('\0')) {
    res.statusCode = 400;
    res.end('Bad Request');
    return;
  }

  const fullPath = path.resolve(PUBLIC_DIR, `.${decoded}`);
  const rel = path.relative(PUBLIC_DIR, fullPath);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile()) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    if (ext === '.html') {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' https://esm.sh; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data: blob:; connect-src 'self' https: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
      );
    }
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const data = await fs.readFile(fullPath);
    res.end(data);
  } catch {
    res.statusCode = 404;
    res.end('Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const p = url.pathname;
    if (p === '/api/run' || p === '/api/run.js') {
      await runHandler(req, res);
      return;
    }
    if (p === '/api/mcp' || p === '/api/mcp.js') {
      await mcpHandler(req, res);
      return;
    }
    if (p === '/api/jupiter-quote' || p === '/api/jupiter-quote.js') {
      await jupiterQuoteHandler(req, res);
      return;
    }
    if (p === '/api/jupiter-swap' || p === '/api/jupiter-swap.js') {
      await jupiterSwapHandler(req, res);
      return;
    }
    if (p === '/api/card.svg' || p === '/api/card.svg.js') {
      await cardSvgHandler(req, res);
      return;
    }
    if (p === '/skill/SKILL.md' || p === '/SKILL.md') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.statusCode = 405;
        res.setHeader('Allow', 'GET, HEAD');
        res.end('Method Not Allowed');
        return;
      }
      try {
        const md = await fs.readFile(SKILL_PATH);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.end(req.method === 'HEAD' ? undefined : md);
      } catch {
        res.statusCode = 404;
        res.end('Not Found');
      }
      return;
    }

    await serveStatic(req, url.pathname, res);
  } catch {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  }
});

server.listen(PORT, () => {
  console.log(`SoV-Money Core Agents running at http://localhost:${PORT}`);
});
