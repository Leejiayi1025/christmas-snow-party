#!/usr/bin/env node
/**
 * 一键把「圣诞雪夜派对」发布到 GitHub Pages（公开链接，手机扫码/点开就能和 TA 联机玩）。
 *
 *   npm run deploy
 *
* 它做了四件事：
 *   1. 用 /christmas-snow-party/ 作为路径前缀构建线上版本（输出到 dist-pages/，不影响本机的 dist/）
 *   2. 确保 GitHub 上有名为 christmas-snow-party 的公开仓库
 *   3. 把 dist 推送到仓库的 gh-pages 分支
 *   4. 打开 GitHub Pages（如果还没打开），并等链接可以访问
 *
 * 需要：本机装有 git、gh，并且已经 `gh auth login`。
 * 想换成别的仓库名：设置环境变量 GITHUB_REPO（同时把 package.json 里 build:pages 的路径前缀改掉）。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = process.env.GITHUB_REPO || 'christmas-snow-party';
const DIST = path.join(ROOT, 'dist-pages');

function runGh(args, { inherit = false } = {}) {
  return execFileSync('gh', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: inherit ? ['ignore', 'inherit', 'inherit'] : ['ignore', 'pipe', 'pipe'],
  });
}

function git(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}

function fail(message) {
  console.error(`\n发布失败：${message}\n`);
  process.exit(1);
}

// 1. 确认 gh 已登录
let owner;
try {
  owner = runGh(['api', 'user', '--jq', '.login']).trim();
} catch {
  fail('没有检测到已登录的 GitHub CLI（gh）。请先在终端运行 gh auth login，再重新执行 npm run deploy。');
}
if (!owner) fail('没能读取 GitHub 用户名，请确认 gh auth login 已完成。');
const repoFull = `${owner}/${REPO}`;
const pagesUrl = `https://${owner.toLowerCase()}.github.io/${REPO}/`;

console.log(`\n▸ 发布目标：${repoFull}  →  ${pagesUrl}\n`);

// 2. 确认仓库存在，不存在就创建公开仓库
let repoExists = true;
try {
  runGh(['repo', 'view', repoFull, '--json', 'name']);
} catch {
  repoExists = false;
}
if (!repoExists) {
  console.log('▸ 第一次发布：正在创建公开仓库 …');
  try {
    runGh([
      'repo',
      'create',
      REPO,
      '--public',
      '--description',
      '圣诞雪夜派对：两个人的圣诞联机小游戏（14 款双人联机小游戏 · 登录 / 游客体验）· Two-player online Christmas mini games.',
    ]);
  } catch (error) {
    fail(`创建仓库失败：${error.stderr?.toString().trim() || error.message}`);
  }
}

// 3. 构建线上版本
console.log('▸ 正在构建线上版本 …');
try {
  execSync('npm run build:pages', { cwd: ROOT, stdio: 'inherit' });
} catch {
  fail('构建失败，请查看上面的报错信息。');
}
if (!fs.existsSync(path.join(DIST, 'index.html'))) fail('构建完成但没有找到 dist-pages/index.html。');
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

// 4. 把 dist 推到 gh-pages 分支
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-deploy-'));
try {
  console.log('▸ 正在上传到 gh-pages 分支 …');
  fs.cpSync(DIST, tempDir, { recursive: true });
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
  git(['init', '-q'], tempDir);
  git(['checkout', '-q', '-b', 'gh-pages'], tempDir);
  git(['add', '-A'], tempDir);
  git(
    [
      '-c',
      'user.name=Snow Party',
      '-c',
      `user.email=${owner}@users.noreply.github.com`,
      'commit',
      '-q',
      '-m',
      `Deploy Snowy Christmas Party · ${stamp} UTC`,
    ],
    tempDir,
  );
  git(['remote', 'add', 'origin', `https://github.com/${repoFull}.git`], tempDir);
  try {
    git(['push', '-q', '-f', 'origin', 'gh-pages'], tempDir);
  } catch (error) {
    fail(`推送失败：${error.stderr?.toString().trim() || error.message}`);
  }
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

// 5. 打开 GitHub Pages 并等待生效
console.log('▸ 正在检查 GitHub Pages 设置 …');
let pages = null;
try {
  pages = JSON.parse(runGh(['api', `repos/${repoFull}/pages`]));
} catch {
  pages = null;
}
try {
  if (!pages) {
    runGh([
      'api',
      '-X',
      'POST',
      `repos/${repoFull}/pages`,
      '-f',
      'build_type=legacy',
      '-f',
      'source[branch]=gh-pages',
      '-f',
      'source[path]=/',
    ]);
  } else if (pages.build_type && pages.build_type !== 'legacy') {
    runGh([
      'api',
      '-X',
      'PUT',
      `repos/${repoFull}/pages`,
      '-f',
      'build_type=legacy',
      '-f',
      'source[branch]=gh-pages',
      '-f',
      'source[path]=/',
    ]);
  }
} catch (error) {
  console.warn(`  （设置 Pages 时提示：${error.stderr?.toString().trim() || error.message}）`);
}

console.log('▸ 等待线上链接生效（通常 20～90 秒）…');
let live = false;
for (let attempt = 0; attempt < 30; attempt += 1) {
  await new Promise((resolve) => setTimeout(resolve, 5000));
  try {
    const response = await fetch(pagesUrl, { redirect: 'follow' });
    if (response.ok) {
      const html = await response.text();
      if (html.includes('id="root"')) {
        live = true;
        break;
      }
    }
  } catch {
    /* 还没生效，继续等 */
  }
  process.stdout.write(`  … 已等待 ${(attempt + 1) * 5} 秒\r`);
}

if (live) {
  console.log(`\n✅ 发布成功！手机打开：${pagesUrl}\n`);
} else {
  console.log(`\n✅ 已推送完成，但链接还在生效中。稍等 1～3 分钟再打开：${pagesUrl}\n`);
}
