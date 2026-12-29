import * as THREE from 'three';
import type { BoardData } from './board.ts';

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Large-format carpet tiles in a cool stone grey. */
export function makeFloorTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(512, 512, (ctx, w, h) => {
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const tile = w / 2;
    for (let x = 0; x < 2; x++) {
      for (let y = 0; y < 2; y++) {
        const v = Math.round(132 + rand() * 9);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
        ctx.fillRect(x * tile, y * tile, tile, tile);
      }
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
    ctx.fillStyle = 'rgba(30, 34, 42, 0.28)';
    for (let i = 0; i < 2; i++) {
      ctx.fillRect(i * tile, 0, 2, h);
      ctx.fillRect(0, i * tile, w, 2);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5.4, 3.4);
  return tex;
}

/** Downtown skyline at dusk seen through the curtain wall. */
export function makeSkyTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#34507a');
    sky.addColorStop(0.6, '#7f9cc0');
    sky.addColorStop(1, '#e9c9a8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    let seed = 19;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const layer = (color: string, minH: number, maxH: number, step: number, lit: number): void => {
      let x = -10;
      while (x < w) {
        const bw = step + rand() * step * 0.7;
        const bh = minH + rand() * (maxH - minH);
        ctx.fillStyle = color;
        ctx.fillRect(x, h - bh, bw, bh);
        ctx.fillStyle = 'rgba(255, 226, 170, 0.75)';
        for (let wy = h - bh + 8; wy < h - 6; wy += 11) {
          for (let wx = x + 5; wx < x + bw - 4; wx += 8) {
            if (rand() < lit) ctx.fillRect(wx, wy, 3, 5);
          }
        }
        x += bw + 3;
      }
    };
    layer('#6c84a8', 90, 230, 24, 0.12);
    layer('#43587c', 70, 180, 30, 0.22);
    layer('#263450', 40, 120, 40, 0.28);
  });
}

/** Company lettering for the reception wall. */
export function makeSignTexture(name: string): THREE.CanvasTexture {
  return canvasTexture(1024, 220, (ctx, w, h) => {
    ctx.fillStyle = '#171a20';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8936b';
    for (const [x, y] of [[56, 58], [112, 58], [56, 114], [112, 114]] as const) ctx.fillRect(x, y, 48, 48);
    ctx.fillStyle = '#f4f1ec';
    ctx.font = "600 76px 'Geist Variable', ui-sans-serif, system-ui, sans-serif";
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 196, h / 2, w - 230);
  });
}

/** Shared grayscale "code on a dark screen" texture, tinted per status by the screen material. */
export function makeCodeTexture(): THREE.CanvasTexture {
  return canvasTexture(160, 96, (ctx, w, h) => {
    ctx.fillStyle = '#121a2b';
    ctx.fillRect(0, 0, w, h);
    // Title bar dots
    ctx.fillStyle = '#e6edf8';
    ctx.fillRect(8, 7, 22, 4);
    ctx.fillStyle = 'rgba(230, 237, 248, 0.45)';
    ctx.fillRect(w - 34, 7, 26, 4);
    let seed = 41;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const shades = ['#e8eefb', '#b8c6e0', '#93a6c8', '#6f82a5'];
    let y = 20;
    for (let line = 0; line < 9 && y < h - 8; line++) {
      let x = 8 + (line % 4) * 8;
      const tokens = 2 + Math.floor(rand() * 3);
      for (let t = 0; t < tokens && x < w - 14; t++) {
        const tw = 10 + rand() * 30;
        ctx.fillStyle = shades[Math.floor(rand() * shades.length)] ?? '#b8c6e0';
        ctx.globalAlpha = 0.55 + rand() * 0.4;
        ctx.fillRect(x, y, Math.min(tw, w - 8 - x), 4);
        x += tw + 6;
      }
      ctx.globalAlpha = 1;
      y += 8;
    }
  });
}

export const BOARD_SIZE = { width: 1240, height: 360 };

const SANS = "'Geist Variable', ui-sans-serif, system-ui, sans-serif";

export function drawBoard(ctx: CanvasRenderingContext2D, data: BoardData): void {
  const { width: w, height: h } = BOARD_SIZE;
  ctx.fillStyle = '#0e1116';
  ctx.fillRect(0, 0, w, h);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f4f1ec';
  ctx.font = `600 42px ${SANS}`;
  ctx.fillText(data.name, 36, 52, w - 320);
  ctx.textAlign = 'right';
  ctx.fillStyle = data.approvals > 0 ? '#f5c676' : '#80e4b6';
  ctx.font = `600 36px ${SANS}`;
  ctx.fillText(data.approvals > 0 ? 'Waiting on you' : 'All clear', w - 36, 52);

  const stats: [string, number, string][] = [
    ['Active seats', data.active, '#80e4b6'],
    ['In flight', data.running, '#b0c8ff'],
    ['To approve', data.approvals, '#f5c676'],
    ['Failed', data.failed, '#ff9d9d'],
  ];
  const column = (w - 72) / stats.length;
  ctx.textAlign = 'left';
  stats.forEach(([label, value, color], i) => {
    const x = 36 + i * column;
    // Zero stays quiet so anything non-zero stands out across the room.
    ctx.fillStyle = value > 0 ? color : '#5b626e';
    ctx.font = `700 116px ${SANS}`;
    ctx.fillText(String(value), x, 180);
    ctx.fillStyle = '#9aa1ad';
    ctx.font = `600 40px ${SANS}`;
    ctx.fillText(label, x, 232);
  });

  const pod = (w - 72) / data.pods.length;
  data.pods.forEach((p, i) => {
    const x = 36 + i * pod;
    const bar = pod - 22;
    ctx.fillStyle = '#252a33';
    ctx.fillRect(x, 270, bar, 16);
    ctx.fillStyle = p.color;
    ctx.fillRect(x, 270, p.total ? (bar * p.active) / p.total : 0, 16);
    ctx.fillRect(x, 270, 6, 16);
    ctx.fillStyle = '#d5d9e0';
    ctx.font = `600 34px ${SANS}`;
    ctx.fillText(p.label, x, 332, bar);
  });
}
