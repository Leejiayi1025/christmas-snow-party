// 生成 PWA 图标与 favicon：夜空 + 戴圣诞帽的小雪人
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const outDir = path.resolve('public');
await mkdir(outDir, { recursive: true });

function buildSvg({ rounded = true, scale = 1 } = {}) {
  const bgRadius = rounded ? 112 : 0;
  const g = scale === 1 ? '' : `translate(${256 * (1 - scale)} ${256 * (1 - scale)}) scale(${scale})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0" stop-color="#1d3f73"/>
      <stop offset="0.55" stop-color="#0e2246"/>
      <stop offset="1" stop-color="#081428"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="46%" r="48%">
      <stop offset="0" stop-color="#5aa7ff" stop-opacity="0.42"/>
      <stop offset="1" stop-color="#5aa7ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="snow" cx="38%" cy="32%" r="75%">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.65" stop-color="#e8f1ff"/>
      <stop offset="1" stop-color="#b9cdf0"/>
    </radialGradient>
    <linearGradient id="hat" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff6b5e"/>
      <stop offset="1" stop-color="#c92f3a"/>
    </linearGradient>
    <linearGradient id="scarf" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#2fd08a"/>
      <stop offset="1" stop-color="#128a63"/>
    </linearGradient>
    <clipPath id="clip"><rect width="512" height="512" rx="${bgRadius}"/></clipPath>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="512" height="512" fill="url(#bg)"/>
    <circle cx="256" cy="250" r="250" fill="url(#glow)"/>
    <!-- 背景雪丘 -->
    <path d="M-20 430 Q120 360 256 410 T540 400 V540 H-20Z" fill="#dbe8ff" opacity="0.22"/>
    <path d="M-20 470 Q140 405 280 448 T540 440 V540 H-20Z" fill="#eaf3ff" opacity="0.3"/>
    <!-- 小星星 -->
    <g fill="#ffe2a1">
      <path d="M86 108 l6 16 16 6 -16 6 -6 16 -6 -16 -16 -6 16 -6z" opacity="0.95"/>
      <path d="M420 92 l4.5 12 12 4.5 -12 4.5 -4.5 12 -4.5 -12 -12 -4.5 12 -4.5z" opacity="0.9"/>
      <path d="M438 322 l3.5 9 9 3.5 -9 3.5 -3.5 9 -3.5 -9 -9 -3.5 9 -3.5z" opacity="0.75"/>
      <circle cx="120" cy="228" r="5" opacity="0.7"/>
      <circle cx="398" cy="196" r="4" opacity="0.7"/>
      <circle cx="78" cy="330" r="4" opacity="0.55"/>
    </g>
    <g transform="${g}">
      <!-- 影子 -->
      <ellipse cx="256" cy="452" rx="132" ry="22" fill="#04101f" opacity="0.45"/>
      <!-- 围巾 -->
      <path d="M150 372 Q256 420 362 372 L368 398 Q256 452 144 398Z" fill="url(#scarf)"/>
      <path d="M338 392 l34 8 -10 46 -30 -8z" fill="#1aa774"/>
      <!-- 雪人身体 -->
      <circle cx="256" cy="392" r="92" fill="url(#snow)"/>
      <circle cx="222" cy="428" r="9" fill="#2b3648"/>
      <circle cx="256" cy="440" r="9" fill="#2b3648"/>
      <circle cx="290" cy="428" r="9" fill="#2b3648"/>
      <!-- 雪人脑袋 -->
      <circle cx="256" cy="268" r="118" fill="url(#snow)"/>
      <!-- 腮红 -->
      <ellipse cx="180" cy="308" rx="24" ry="15" fill="#ff9aa2" opacity="0.75"/>
      <ellipse cx="332" cy="308" rx="24" ry="15" fill="#ff9aa2" opacity="0.75"/>
      <!-- 眼睛 -->
      <ellipse cx="214" cy="272" rx="15" ry="18" fill="#1b2433"/>
      <ellipse cx="298" cy="272" rx="15" ry="18" fill="#1b2433"/>
      <circle cx="219" cy="265" r="5.5" fill="#ffffff"/>
      <circle cx="303" cy="265" r="5.5" fill="#ffffff"/>
      <!-- 胡萝卜鼻子 -->
      <path d="M248 296 L286 312 L250 318 Q242 307 248 296Z" fill="#ff8a2b"/>
      <path d="M250 318 Q242 307 248 296 L256 306Z" fill="#f26b1d" opacity="0.6"/>
      <!-- 微笑 -->
      <path d="M226 336 Q256 356 286 336" fill="none" stroke="#1b2433" stroke-width="8" stroke-linecap="round"/>
      <!-- 圣诞帽 -->
      <path d="M148 196 Q160 108 262 96 Q340 92 356 178 Q300 160 256 164 Q198 168 148 196Z" fill="url(#hat)"/>
      <path d="M336 116 Q400 120 398 174 Q384 160 360 168 Q360 140 336 116Z" fill="url(#hat)"/>
      <path d="M132 196 Q256 158 380 190 Q392 196 388 214 Q256 182 124 222 Q116 208 132 196Z" fill="#ffffff"/>
      <circle cx="398" cy="180" r="27" fill="#ffffff"/>
      <circle cx="390" cy="172" r="9" fill="#dbe7fa"/>
    </g>
  </g>
</svg>`;
}

const full = buildSvg();
await writeFile(path.join(outDir, 'favicon.svg'), full, 'utf8');

const png = (svg) => sharp(Buffer.from(svg)).png();
await png(full).resize(192, 192).toFile(path.join(outDir, 'pwa-192x192.png'));
await png(full).resize(512, 512).toFile(path.join(outDir, 'pwa-512x512.png'));
await png(full).resize(180, 180).toFile(path.join(outDir, 'apple-touch-icon.png'));
await png(buildSvg({ rounded: false, scale: 0.8 })).resize(512, 512).toFile(path.join(outDir, 'maskable-512x512.png'));

console.log('icons generated: favicon.svg, pwa-192, pwa-512, maskable-512, apple-touch-icon');
