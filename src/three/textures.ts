import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

function make(key: string, width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.Texture {
  const existing = cache.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  cache.set(key, texture);
  return texture;
}

/** Soft radial glow used by additive sprites (lamps, stars, windows). */
export function glowTexture(): THREE.Texture {
  return make('glow', 128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.62)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Round soft particle for snow and stars. */
export function dotTexture(): THREE.Texture {
  return make('dot', 64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.25)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Puzzle-like snow burst blob for hits. */
export function blobTexture(): THREE.Texture {
  return make('blob', 64, 64, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * w * 0.3, h / 2 + Math.sin(a) * w * 0.3, w * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Six-arm snowflake for drifting foreground flakes. */
export function snowflakeTexture(): THREE.Texture {
  return make('flake', 96, 96, (ctx, w, h) => {
    ctx.translate(w / 2, h / 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 6;
    for (let i = 0; i < 6; i += 1) {
      ctx.save();
      ctx.rotate((i / 6) * Math.PI * 2);
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -34);
      ctx.stroke();
      ctx.lineWidth = 3.4;
      for (const [y, len] of [
        [-18, 9],
        [-26, 7],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(len, y - len * 0.75);
        ctx.moveTo(0, y);
        ctx.lineTo(-len, y - len * 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Glossy round sticker badge with an emoji/symbol inside (used as a 3D sprite). */
export function badgeTexture(symbol: string, top: string, bottom: string, ring = '#ffffff', fg = '#5a3200'): THREE.Texture {
  const key = `badge:${symbol}:${top}:${bottom}:${ring}:${fg}`;
  const existing = cache.get(key);
  if (existing) return existing;
  const texture = make(key, 256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 16, 0, 240);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.beginPath();
    ctx.arc(128, 128, 112, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 12;
    ctx.strokeStyle = ring;
    ctx.stroke();
    const hl = ctx.createLinearGradient(0, 30, 0, 120);
    hl.addColorStop(0, 'rgba(255,255,255,0.55)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath();
    ctx.ellipse(128, 80, 72, 42, 0, 0, Math.PI * 2);
    ctx.fillStyle = hl;
    ctx.fill();
    ctx.font = '700 132px "Fredoka", "ZCOOL KuaiLe", "PingFang SC", "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fg;
    if (symbol === 'check') {
      ctx.strokeStyle = fg;
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(72, 132);
      ctx.lineTo(112, 172);
      ctx.lineTo(184, 92);
      ctx.stroke();
    } else if (symbol === 'cross') {
      ctx.strokeStyle = fg;
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(86, 88);
      ctx.lineTo(170, 172);
      ctx.moveTo(170, 88);
      ctx.lineTo(86, 172);
      ctx.stroke();
    } else {
      ctx.fillText(symbol, 128, 138);
    }
  });
  return texture;
}

/** Cute crayon doodle used on the easel in the draw-and-guess stage. */
export function easelTexture(): THREE.Texture {
  return make('easel', 512, 384, (ctx, w, h) => {
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(120,90,60,0.1)';
    for (let y = 24; y < h; y += 34) {
      for (let x = 24; x < w; x += 34) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // snow mound
    ctx.strokeStyle = '#7fd0ff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(96, 330);
    ctx.quadraticCurveTo(256, 296, 416, 330);
    ctx.stroke();
    // snowman
    ctx.strokeStyle = '#33405c';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(252, 266, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(252, 182, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#33405c';
    ctx.beginPath();
    ctx.arc(240, 174, 6, 0, Math.PI * 2);
    ctx.arc(264, 174, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8a2b';
    ctx.beginPath();
    ctx.moveTo(252, 184);
    ctx.lineTo(290, 193);
    ctx.lineTo(252, 201);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8453c';
    ctx.beginPath();
    ctx.arc(252, 250, 7, 0, Math.PI * 2);
    ctx.arc(252, 280, 7, 0, Math.PI * 2);
    ctx.fill();
    // hat
    ctx.strokeStyle = '#e8453c';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(216, 148);
    ctx.lineTo(290, 148);
    ctx.stroke();
    ctx.fillStyle = '#e8453c';
    ctx.fillRect(228, 100, 50, 48);
    ctx.fillStyle = '#fff6ea';
    ctx.beginPath();
    ctx.arc(253, 94, 11, 0, Math.PI * 2);
    ctx.fill();
    // arms
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(202, 254);
    ctx.lineTo(162, 224);
    ctx.moveTo(302, 254);
    ctx.lineTo(346, 222);
    ctx.stroke();
    // snowflakes
    ctx.strokeStyle = '#7fd0ff';
    ctx.lineWidth = 6;
    for (const [x, y] of [
      [96, 112],
      [426, 128],
      [84, 214],
      [430, 262],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x - 13, y);
      ctx.lineTo(x + 13, y);
      ctx.moveTo(x, y - 13);
      ctx.lineTo(x, y + 13);
      ctx.moveTo(x - 9, y - 9);
      ctx.lineTo(x + 9, y + 9);
      ctx.moveTo(x + 9, y - 9);
      ctx.lineTo(x - 9, y + 9);
      ctx.stroke();
    }
    // heart
    ctx.fillStyle = '#ff7a95';
    ctx.beginPath();
    ctx.moveTo(388, 196);
    ctx.bezierCurveTo(368, 176, 352, 198, 388, 222);
    ctx.bezierCurveTo(424, 198, 408, 176, 388, 196);
    ctx.fill();
  });
}

/** Cute Rudolph face sprite for the whack-a-reindeer mini game. */
export function reindeerTexture(): THREE.Texture {
  return make('reindeer', 256, 256, (ctx) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // antlers
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 13;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(128 + side * 46, 94);
      ctx.quadraticCurveTo(128 + side * 58, 58, 128 + side * 72, 36);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(128 + side * 58, 66);
      ctx.quadraticCurveTo(128 + side * 82, 58, 128 + side * 94, 44);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(128 + side * 66, 50);
      ctx.quadraticCurveTo(128 + side * 54, 34, 128 + side * 54, 22);
      ctx.stroke();
    }
    // ears
    ctx.fillStyle = '#9c5f36';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(128 + side * 74, 116, 27, 15, side * -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f6c9a4';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(128 + side * 76, 118, 15, 8, side * -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // head
    const head = ctx.createRadialGradient(110, 104, 10, 128, 142, 86);
    head.addColorStop(0, '#c98455');
    head.addColorStop(1, '#9a5a32');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.ellipse(128, 142, 76, 70, 0, 0, Math.PI * 2);
    ctx.fill();
    // muzzle
    ctx.fillStyle = '#f8ddc0';
    ctx.beginPath();
    ctx.ellipse(128, 172, 48, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    // cheeks
    ctx.fillStyle = 'rgba(255, 130, 140, 0.55)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(128 + side * 50, 160, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // eyes
    ctx.fillStyle = '#2a1a12';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(128 + side * 30, 132, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(128 + side * 26, 128, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // eyebrows
    ctx.strokeStyle = '#6d3f22';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(86, 116);
    ctx.lineTo(104, 112);
    ctx.moveTo(170, 116);
    ctx.lineTo(152, 112);
    ctx.stroke();
    // glowing red nose
    const nose = ctx.createRadialGradient(122, 158, 3, 128, 166, 24);
    nose.addColorStop(0, '#ff9a8c');
    nose.addColorStop(0.45, '#f2463c');
    nose.addColorStop(1, '#c21f1f');
    ctx.fillStyle = nose;
    ctx.beginPath();
    ctx.ellipse(128, 166, 22, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(120, 158, 7, 4.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    // smile
    ctx.strokeStyle = '#7a4426';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 184, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // little hat band / highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(128, 142, 58, Math.PI * 1.12, Math.PI * 1.48);
    ctx.stroke();
  });
}

/** 7×6 snowy cabinet playfield for the connect-four mini game (draw holes bottom-up). */
export function connectBoardTexture(cols = 7, rows = 6): THREE.Texture {
  const W = Math.round(cols * 91.4);
  const H = Math.round(rows * 91.4);
  const key = `connectboard-${cols}x${rows}`;
  return make(key, W, H, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1c3f78');
    bg.addColorStop(1, '#10264c');
    roundRect(ctx, 2, 2, W - 4, H - 4, 30);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    roundRect(ctx, 8, 8, W - 16, H - 16, 26);
    ctx.stroke();
    const cw = W / cols;
    const ch = H / rows;
    const rr = cw * 0.4;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const cx = (c + 0.5) * cw;
        const cy = H - (r + 0.5) * ch;
        const g = ctx.createRadialGradient(cx, cy - rr * 0.35, rr * 0.1, cx, cy, rr);
        g.addColorStop(0, '#06122b');
        g.addColorStop(0.72, '#0a1c3d');
        g.addColorStop(1, '#142c56');
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.stroke();
      }
    }
  });
}

const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Segoe UI Symbol", sans-serif';

/** Card front: cream rounded card with a gradient ring and a big emoji. */
export function cardFaceTexture(emoji: string, accent: string): THREE.Texture {
  const key = `cardface:${emoji}:${accent}`;
  const existing = cache.get(key);
  if (existing) return existing;
  const texture = make(key, 256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#fffdf6');
    g.addColorStop(1, '#ffeecb');
    roundRect(ctx, 8, 8, 240, 240, 44);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = accent;
    roundRect(ctx, 16, 16, 224, 224, 38);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    roundRect(ctx, 34, 30, 188, 50, 25);
    ctx.fill();
    ctx.font = `136px ${EMOJI_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 128, 142);
  });
  return texture;
}

/** Card back: deep-blue festive card with a golden star. */
export function cardBackTexture(): THREE.Texture {
  return make('cardback', 256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#22509c');
    g.addColorStop(1, '#0d2450');
    roundRect(ctx, 8, 8, 240, 240, 44);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#ffd36b';
    roundRect(ctx, 16, 16, 224, 224, 38);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 4;
    for (let i = -256; i < 256; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i + 36, 36);
      ctx.lineTo(i + 220, 220);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd36b';
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 62 : 27;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [dx, dy, dr] of [
      [76, 66, 6],
      [186, 82, 4.5],
      [178, 188, 5],
    ] as const) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Rounded name tag rendered above a player's mascot. */
export function nameTagTexture(text: string, color: string): THREE.Texture {
  const key = `tag:${text}:${color}`;
  const existing = cache.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const safe = text.slice(0, 8);
    ctx.font = '700 44px "Fredoka", "ZCOOL KuaiLe", "PingFang SC", "Microsoft YaHei", sans-serif';
    const width = Math.min(296, Math.max(112, ctx.measureText(safe).width + 56));
    const x = (320 - width) / 2;
    const y = 16;
    const h = 64;
    const r = 32;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + h, r);
    ctx.arcTo(x + width, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
    ctx.fillStyle = 'rgba(8,20,40,0.82)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(safe, 160, y + h / 2 + 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, texture);
  return texture;
}
