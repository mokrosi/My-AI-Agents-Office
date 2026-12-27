import * as THREE from 'three';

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

/** Honey-oak plank floor: staggered boards with soft grain and warm tonal variation. */
export function makeWoodTexture(): THREE.CanvasTexture {
  const tex = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b98a5e';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const boardH = h / rows;
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let r = 0; r < rows; r++) {
      const y = r * boardH;
      const offset = (r % 2) * 96 + rand() * 24;
      for (let b = -1; b < 3; b++) {
        const x = offset + b * 208;
        const tone = 0.9 + rand() * 0.22;
        const R = Math.round(193 * tone);
        const G = Math.round(143 * tone);
        const B = Math.round(97 * tone);
        ctx.fillStyle = `rgb(${R},${G},${B})`;
        ctx.fillRect(x, y, 206, boardH);
        // Grain streaks
        ctx.strokeStyle = `rgba(86, 52, 28, ${0.1 + rand() * 0.1})`;
        ctx.lineWidth = 1;
        for (let g = 0; g < 5; g++) {
          const gy = y + 4 + rand() * (boardH - 8);
          ctx.beginPath();
          ctx.moveTo(x + 4, gy);
          ctx.bezierCurveTo(x + 60, gy + rand() * 6 - 3, x + 130, gy + rand() * 6 - 3, x + 202, gy + rand() * 4 - 2);
          ctx.stroke();
        }
        // Board end seam
        ctx.fillStyle = 'rgba(62, 38, 22, 0.38)';
        ctx.fillRect(x, y, 2, boardH);
      }
      ctx.fillStyle = 'rgba(62, 38, 22, 0.42)';
      ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = 'rgba(255, 238, 214, 0.14)';
      ctx.fillRect(0, y + 2, w, 1.5);
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3.2);
  return tex;
}

/** Late-afternoon skyline seen through the windows: sunset peach melting into indigo. */
export function makeSkyTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2b2f5e');
    sky.addColorStop(0.34, '#6d4a7c');
    sky.addColorStop(0.58, '#d97a5f');
    sky.addColorStop(0.78, '#f4b06a');
    sky.addColorStop(1, '#f8d9a0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Low sun
    const sun = ctx.createRadialGradient(w * 0.68, h * 0.66, 4, w * 0.68, h * 0.66, 92);
    sun.addColorStop(0, 'rgba(255, 245, 214, 0.98)');
    sun.addColorStop(0.28, 'rgba(255, 208, 138, 0.85)');
    sun.addColorStop(1, 'rgba(255, 190, 120, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    // Distant skyline layers
    let seed = 19;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const layer = (color: string, baseY: number, minH: number, maxH: number, step: number): void => {
      ctx.fillStyle = color;
      let x = -10;
      while (x < w) {
        const bw = step + rand() * step * 0.8;
        const bh = minH + rand() * (maxH - minH);
        ctx.fillRect(x, baseY - bh, bw, bh + (h - baseY));
        // lit windows
        ctx.fillStyle = 'rgba(255, 221, 160, 0.5)';
        for (let wy = baseY - bh + 8; wy < baseY - 6; wy += 12) {
          for (let wx = x + 5; wx < x + bw - 4; wx += 10) {
            if (rand() > 0.62) ctx.fillRect(wx, wy, 4, 5);
          }
        }
        ctx.fillStyle = color;
        x += bw + 2;
      }
    };
    layer('#8d5a7c', h * 0.84, 34, 96, 26);
    layer('#5b3d68', h * 0.9, 26, 84, 30);
    layer('#33264d', h * 0.97, 22, 64, 36);

    // Autumn tree crowns along the bottom
    for (let i = 0; i < 16; i++) {
      const tx = i * 36 + rand() * 20;
      const ty = h - 8 - rand() * 22;
      const radius = 16 + rand() * 16;
      const colors = ['#c9642f', '#e08a3c', '#a8482c', '#d99a3a'];
      ctx.fillStyle = colors[i % colors.length] ?? '#c9642f';
      ctx.beginPath();
      ctx.arc(tx, ty, radius, 0, Math.PI * 2);
      ctx.fill();
    }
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

/** Whiteboard with sticky notes, sprint columns and a small burn-up chart. */
export function makeWhiteboardTexture(): THREE.CanvasTexture {
  return canvasTexture(640, 280, (ctx, w, h) => {
    ctx.fillStyle = '#f1ede4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d9d4ca';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillStyle = '#2b3345';
    ctx.font = '600 20px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('SPRINT BOARD — CODING AGENTS HQ', 24, 34);
    ctx.fillStyle = '#8b94a6';
    ctx.font = '500 12px ui-monospace, monospace';
    ctx.fillText('plan → build → test → review → ship', 24, 52);

    const cols = [
      { x: 24, title: 'TODO', color: '#f0b04a' },
      { x: 190, title: 'IN PROGRESS', color: '#4f8cff' },
      { x: 356, title: 'REVIEW', color: '#b56bff' },
      { x: 522, title: 'DONE', color: '#2fbf71' },
    ];
    for (const col of cols) {
      ctx.fillStyle = col.color;
      ctx.fillRect(col.x, 68, 12, 12);
      ctx.fillStyle = '#4b5365';
      ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
      ctx.fillText(col.title, col.x + 18, 79);
      ctx.fillStyle = 'rgba(43, 51, 69, 0.14)';
      ctx.fillRect(col.x, 88, 108, 2);
    }
    const notes: [number, number, string, string][] = [
      [24, 100, '#ffe08a', 'tests'],
      [24, 152, '#ffc7b8', 'hooks'],
      [24, 204, '#bfe3ff', 'docs'],
      [190, 100, '#ffe08a', 'pr #8'],
      [190, 152, '#d6f5c8', 'clawd'],
      [356, 100, '#ffc7b8', 'gate'],
      [356, 152, '#bfe3ff', 'rooms'],
      [522, 100, '#d6f5c8', 'hq'],
      [522, 152, '#ffe08a', 'ci'],
    ];
    for (const [x, y, color, label] of notes) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 96, 42);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y + 36, 96, 6);
      ctx.fillStyle = '#3a3340';
      ctx.font = '600 15px ui-monospace, monospace';
      ctx.fillText(label, x + 10, y + 24);
    }
    // Burn-up sparkline
    ctx.strokeStyle = '#d97757';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(24, 266);
    ctx.lineTo(96, 252);
    ctx.lineTo(170, 256);
    ctx.lineTo(260, 226);
    ctx.lineTo(350, 232);
    ctx.lineTo(450, 188);
    ctx.lineTo(540, 176);
    ctx.lineTo(616, 128);
    ctx.stroke();
  });
}

/** Framed poster hung by the door. */
export function makePosterTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 320, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1f2547');
    bg.addColorStop(1, '#3c2a45');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Abstract clay block mascot
    ctx.fillStyle = '#d97757';
    ctx.beginPath();
    ctx.roundRect(58, 96, 140, 92, 26);
    ctx.fill();
    ctx.fillStyle = '#241c2b';
    ctx.fillRect(96, 128, 12, 26);
    ctx.fillRect(148, 128, 12, 26);
    ctx.fillStyle = '#f2a283';
    ctx.beginPath();
    ctx.roundRect(40, 108, 24, 30, 10);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(192, 108, 24, 30, 10);
    ctx.fill();
    ctx.fillStyle = '#e8b84a';
    ctx.fillRect(108, 70, 40, 16);
    ctx.fillRect(108, 62, 10, 20);
    ctx.fillRect(138, 62, 10, 20);
    ctx.fillStyle = '#f3ebdc';
    ctx.font = '700 22px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUILD · TEST · SHIP', w / 2, 250);
    ctx.fillStyle = '#b8c0d6';
    ctx.font = '500 12px ui-monospace, monospace';
    ctx.fillText('coding agents office', w / 2, 276);
  });
}
