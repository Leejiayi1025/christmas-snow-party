#!/usr/bin/env node
/**
 * 零依赖本地预览服务器：在电脑上、或让同一 Wi-Fi 下的手机打开已经构建好的礼物网站。
 *
 *   node serve.mjs                        # http://localhost:1226
 *   node serve.mjs --open                 # 同时自动打开浏览器
 *   node serve.mjs --port 5000            # 换一个端口
 *   node serve.mjs --dist other --prefix /merry-christmas/
 *
 * 不依赖 node_modules，只需要电脑上装有 Node.js。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);

function argValue(name, fallback) {
  const index = args.indexOf(name);
  const next = index >= 0 ? args[index + 1] : undefined;
  return next && !next.startsWith('--') ? next : fallback;
}

const startPort = Number(argValue('--port', process.env.PORT || 1226)) || 1226;
const distDir = path.resolve(ROOT, argValue('--dist', 'dist'));
let prefix = argValue('--prefix', '/');
if (!prefix.startsWith('/')) prefix = `/${prefix}`;
if (!prefix.endsWith('/')) prefix = `${prefix}/`;
const shouldOpen = args.includes('--open');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('找不到 dist/index.html —— 请先在这个文件夹里运行：npm run build');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

function plain(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    plain(res, 405, 'Method Not Allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    plain(res, 400, 'Bad Request');
    return;
  }

  if (prefix !== '/') {
    if (pathname === prefix.slice(0, -1)) {
      res.writeHead(302, { Location: prefix });
      res.end();
      return;
    }
    if (!pathname.startsWith(prefix)) {
      plain(res, 404, 'Not Found');
      return;
    }
    pathname = pathname.slice(prefix.length - 1);
  }

  const relative = path.normalize(pathname).replace(/^([/\\])+/, '');
  const filePath = path.join(distDir, relative);
  if (filePath !== distDir && !filePath.startsWith(distDir + path.sep)) {
    plain(res, 403, 'Forbidden');
    return;
  }

  let target = filePath;
  let stat = null;
  try {
    stat = fs.statSync(target);
    if (stat.isDirectory()) {
      target = path.join(target, 'index.html');
      stat = fs.statSync(target);
    }
  } catch {
    stat = null;
  }

  if (!stat) {
    // 只有“看起来像页面”的路径才回退到 index.html；缺失的资源文件老实返回 404。
    if (path.extname(relative)) {
      plain(res, 404, 'Not Found');
      return;
    }
    target = path.join(distDir, 'index.html');
    stat = fs.statSync(target);
  }

  const ext = path.extname(target).toLowerCase();
  const hashedAsset = target.startsWith(path.join(distDir, 'assets') + path.sep) && ext !== '.html';
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': hashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(target).pipe(res);
});

let port = startPort;

function printReady() {
  const local = `http://localhost:${port}${prefix}`;
  console.log('');
  console.log('  🎄 圣诞雪夜派对已经准备好了');
  console.log('  ────────────────────────────────────────────');
  console.log(`  本机打开：   ${local}`);
  const lan = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) lan.push(net.address);
    }
  }
  if (lan.length) {
    for (const ip of lan) console.log(`  手机打开：   http://${ip}:${port}${prefix}   （手机和电脑连同一个 Wi-Fi）`);
  } else {
    console.log('  手机打开：   当前没有检测到局域网地址，请确认电脑已连接 Wi-Fi');
  }
  console.log('  ────────────────────────────────────────────');
  console.log('  关闭这个窗口或按 Ctrl+C 即可停止。');
  console.log('');
  if (shouldOpen) {
    if (process.platform === 'win32') exec(`start "" "${local}"`);
    else if (process.platform === 'darwin') exec(`open "${local}"`);
    else exec(`xdg-open "${local}"`);
  }
}

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && port < startPort + 10) {
    port += 1;
    server.listen(port, '0.0.0.0');
    return;
  }
  console.error(`服务器启动失败：${error.message}`);
  process.exit(1);
});

server.listen(port, '0.0.0.0', printReady);
