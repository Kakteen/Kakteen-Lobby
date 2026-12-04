import * as THREE from 'three';
import type { GameEntry } from '../config/games';

export interface DynamicSignTexture {
  texture: THREE.CanvasTexture;
  update: (highscore: number, bestTimeMs: number | null, clears: number) => void;
}

export interface TextureLibrary {
  atriumMosaic: THREE.CanvasTexture;
  atriumRusticated: THREE.CanvasTexture;
  atriumUpperStone: THREE.CanvasTexture;
  atriumMarble: THREE.CanvasTexture;
  atriumSkylightGlass: THREE.CanvasTexture;
  atriumCrest: THREE.CanvasTexture;
  parkourStone: THREE.CanvasTexture;
  parkourWall: THREE.CanvasTexture;
  timber: THREE.CanvasTexture;
  biolabFloor: THREE.CanvasTexture;
  marioFloor: THREE.CanvasTexture;
  marioBrick: THREE.CanvasTexture;
  marioQuestion: THREE.CanvasTexture;
  spaceshipFloor: THREE.CanvasTexture;
  spaceshipWall: THREE.CanvasTexture;
  stickmanFloor: THREE.CanvasTexture;
  stickmanBackdrop: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  createMarqueeTexture: (game: GameEntry) => THREE.CanvasTexture;
  createParkourMarqueeTexture: () => THREE.CanvasTexture;
  createParkourLeaderboardTexture: () => DynamicSignTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function formatTimeMs(ms: number): string {
  const totalCentis = Math.floor(ms / 10);
  const centis = totalCentis % 100;
  const totalSeconds = Math.floor(totalCentis / 100);
  const secs = totalSeconds % 60;
  const mins = Math.floor(totalSeconds / 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function createTextureLibrary(maxAnisotropy: number): TextureLibrary {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Neo-Renaissance Patterned Mosaic Floor (Vienna Justizpalast Aula motif)
  const atriumMosaic = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#C9BCAA';
    ctx.fillRect(0, 0, 512, 512);

    const drawTile = (ox: number, oy: number, darkCenter: boolean) => {
      const s = 256;
      const cx = ox + s / 2;
      const cy = oy + s / 2;

      // Warm cream-sandstone tile base + taupe border
      ctx.fillStyle = '#CFC3B0';
      ctx.fillRect(ox + 2, oy + 2, s - 4, s - 4);
      ctx.strokeStyle = '#9F8E78';
      ctx.lineWidth = 4;
      ctx.strokeRect(ox + 6, oy + 6, s - 12, s - 12);

      // Terracotta-rose octagonal/diamond ribbon
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = darkCenter ? '#A35E4C' : '#B2725F';
      ctx.fillRect(-74, -74, 148, 148);
      ctx.fillStyle = '#CBC0AD';
      ctx.fillRect(-58, -58, 116, 116);

      // Dark charcoal/slate diamond medallion vs sandstone medallion
      ctx.fillStyle = darkCenter ? '#222834' : '#7D634F';
      ctx.fillRect(-40, -40, 80, 80);

      // Crisp warm ivory inset rosette
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#DDD3C4';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Corner terracotta lozenge accents
      ctx.fillStyle = '#755647';
      for (const [dx, dy] of [
        [ox + 22, oy + 22],
        [ox + s - 22, oy + 22],
        [ox + 22, oy + s - 22],
        [ox + s - 22, oy + s - 22],
      ]) {
        ctx.fillRect(dx - 8, dy - 8, 16, 16);
      }
    };

    drawTile(0, 0, true);
    drawTile(256, 256, true);
    drawTile(256, 0, false);
    drawTile(0, 256, false);

    return track(finalizeTexture(canvas, maxAnisotropy, 7, 8));
  })();

  // 2. Banded Rusticated Limestone Masonry (Ground-floor Arcade Piers & Walls)
  const atriumRusticated = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#AE9A7E';
    ctx.fillRect(0, 0, 512, 512);

    const bandCount = 8;
    const bandH = 512 / bandCount;
    for (let i = 0; i < bandCount; i++) {
      const y = i * bandH;
      ctx.fillStyle = i % 2 === 0 ? '#C2B096' : '#958064';
      ctx.fillRect(0, y + 2, 512, bandH - 4);
      ctx.fillStyle = 'rgba(255, 246, 232, 0.16)';
      ctx.fillRect(0, y + 2, 512, 5);
      ctx.fillStyle = 'rgba(54, 38, 22, 0.28)';
      ctx.fillRect(0, y + bandH - 4, 512, 4);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 1, 2));
  })();

  // 3. Upper Colonnade Cream Travertine & Sandstone Stonework
  const atriumUpperStone = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#BAAB94';
    ctx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = (y / 64) % 2 === 0 ? '#C4B59E' : '#B09F86';
      ctx.fillRect(0, y + 2, 512, 60);
      ctx.fillStyle = 'rgba(84, 66, 48, 0.2)';
      ctx.fillRect(0, y + 60, 512, 4);
    }

    ctx.strokeStyle = 'rgba(98, 78, 56, 0.24)';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 472, 472);
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 1));
  })();

  // 4. Polished Cream-White Marble (Staircase Treads, Balustrades, Columns & Pedestal)
  const atriumMarble = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#D4CBBF';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(130, 114, 96, 0.34)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      const y0 = (i * 41) % 512;
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(150, y0 + 28, 340, y0 - 22, 512, (y0 + 18) % 512);
      ctx.stroke();
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 1, 1));
  })();

  // 5. Vaulted Iron-and-Glass Skylight Grid (Luminous frosted daylight panes + wrought mullions)
  const atriumSkylightGlass = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#DCE7F3');
    grad.addColorStop(0.5, '#CCDCF0');
    grad.addColorStop(1, '#E0EAF6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle sky-glow variance per glass pane
    const cols = 6;
    const rows = 6;
    const cw = 512 / cols;
    const ch = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(175,198,225,0.24)';
        ctx.fillRect(c * cw + 4, r * ch + 4, cw - 8, ch - 8);
      }
    }

    // Crisp dark wrought-iron skylight mullions
    ctx.strokeStyle = '#232830';
    ctx.lineWidth = 8;
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, 512);
      ctx.stroke();
    }
    ctx.lineWidth = 6;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * ch);
      ctx.lineTo(512, r * ch);
      ctx.stroke();
    }

    return track(finalizeTexture(canvas, maxAnisotropy, 3, 2));
  })();

  // 6. Heraldic Spandrel Crest Medallion (Upper Colonnade Relief Shields)
  const atriumCrest = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#D4C3A8';
    ctx.fillRect(0, 0, 256, 256);

    // Gilded oval cartouche
    ctx.fillStyle = '#C99E48';
    ctx.beginPath();
    ctx.ellipse(128, 128, 92, 108, 0, 0, Math.PI * 2);
    ctx.fill();

    // Quartered heraldic shield
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(128, 128, 72, 88, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#7F1D1D';
    ctx.fillRect(40, 20, 88, 108);
    ctx.fillRect(128, 128, 88, 108);
    ctx.fillStyle = '#1E3A5F';
    ctx.fillRect(128, 20, 88, 108);
    ctx.fillRect(40, 128, 88, 108);
    ctx.fillStyle = '#EAB308';
    ctx.fillRect(122, 30, 12, 196);
    ctx.fillRect(46, 122, 164, 12);
    ctx.restore();

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  })();

  // 7. Ancient Greek Travertine Flagstone (Skyline Gauntlet Launch Deck)
  const parkourStone = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#A89882';
    ctx.fillRect(0, 0, 512, 512);

    const rows = 4;
    const cols = 4;
    const cellW = 512 / cols;
    const cellH = 512 / rows;
    const shades = ['#D9CEBC', '#CFC2AE', '#DFD5C5', '#C8BA9F', '#D4C8B4'];

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cellW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cellW + offset;
        const y = r * cellH;
        const shade = shades[(r * 7 + c * 3 + 16) % shades.length];
        ctx.fillStyle = shade;
        ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);
        ctx.fillStyle = 'rgba(255,250,240,0.28)';
        ctx.fillRect(x + 4, y + 4, cellW - 8, 5);
        ctx.fillStyle = 'rgba(92,72,48,0.16)';
        ctx.fillRect(x + 4, y + cellH - 9, cellW - 8, 5);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 3, 3));
  })();

  // 8. Ancient Greek Limestone Parapet Wall (Skyline Gauntlet)
  const parkourWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#9C8B72';
    ctx.fillRect(0, 0, 512, 256);
    const rows = 4;
    const cols = 4;
    const w = 512 / cols;
    const h = 256 / rows;
    const stones = ['#C8B9A0', '#BCAC92', '#D1C3AC', '#B5A388'];
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = stones[(r * 5 + c + 12) % stones.length];
        ctx.fillRect(c * w + shift + 3, r * h + 3, w - 6, h - 6);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 1));
  })();

  // 9. Warm Cedar Timber
  const timber = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#5C3D28';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(36, 20, 10, 0.25)' : 'rgba(130, 88, 56, 0.18)';
      ctx.fillRect(0, i * 7, 256, 3);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 1, 2));
  })();

  // 10. Biolab Neon Grid Floor
  const biolabFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#07111A';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
    ctx.lineWidth = 3;
    const step = 64;
    for (let x = 0; x <= 512; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 0; y <= 512; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
    for (let x = 0; x <= 512; x += step * 2) {
      for (let y = 0; y <= 512; y += step * 2) {
        ctx.fillRect(x - 4, y - 4, 8, 8);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 6));
  })();

  // 11. Mario Grass Checkerboard Floor
  const marioFloor = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    const half = 128;
    const drawTile = (x: number, y: number, base: string, hi: string) => {
      ctx.fillStyle = base;
      ctx.fillRect(x, y, half, half);
      ctx.fillStyle = hi;
      ctx.fillRect(x + 8, y + 8, half - 16, half - 16);
    };
    drawTile(0, 0, '#2E8B57', '#3CB371');
    drawTile(half, half, '#2E8B57', '#3CB371');
    drawTile(half, 0, '#27774A', '#34A064');
    drawTile(0, half, '#27774A', '#34A064');
    return track(finalizeTexture(canvas, maxAnisotropy, 5, 7));
  })();

  // 12. Mario Brick Wall
  const marioBrick = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#4A1F12';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 4;
    const cols = 4;
    const bw = 256 / cols;
    const bh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * bw + shift;
        const by = r * bh;
        ctx.fillStyle = '#B84A27';
        ctx.fillRect(bx + 3, by + 3, bw - 6, bh - 6);
        ctx.fillStyle = '#D9633B';
        ctx.fillRect(bx + 3, by + 3, bw - 6, 7);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 3, 2));
  })();

  // 13. Mario Question Block
  const marioQuestion = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#EAB308';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);

    ctx.fillStyle = '#78350F';
    for (const [rx, ry] of [
      [26, 26],
      [230, 26],
      [26, 230],
      [230, 230],
    ]) {
      ctx.fillRect(rx - 7, ry - 7, 14, 14);
    }

    ctx.fillStyle = '#FFFBEB';
    ctx.font = 'bold 156px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 128, 138);
    return track(finalizeTexture(canvas, maxAnisotropy, 1, 1));
  })();

  // 14. Spaceship Deck Plating
  const spaceshipFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#181E2B';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#2A344B';
    ctx.lineWidth = 4;
    for (let x = 0; x < 512; x += 128) {
      for (let y = 0; y < 512; y += 128) {
        ctx.strokeRect(x + 2, y + 2, 124, 124);
        ctx.fillStyle = '#222A3B';
        ctx.fillRect(x + 14, y + 14, 100, 100);
        ctx.fillStyle = '#384663';
        ctx.fillRect(x + 18, y + 18, 6, 6);
        ctx.fillRect(x + 104, y + 18, 6, 6);
        ctx.fillRect(x + 18, y + 104, 6, 6);
        ctx.fillRect(x + 104, y + 104, 6, 6);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 6));
  })();

  // 15. Spaceship Bulkhead Wall
  const spaceshipWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#1E2536';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#2A334A';
    ctx.fillRect(16, 16, 480, 180);
    ctx.fillStyle = '#F97316';
    for (let i = 0; i < 16; i++) {
      if (i % 2 === 0) {
        ctx.fillRect(i * 32, 214, 24, 16);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 1));
  })();

  // 16. Stickman2DPlatformer Neon Slate & Mint Grid Floor
  const stickmanFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#152A33';
    ctx.fillRect(0, 0, 512, 512);

    const step = 128;
    for (let x = 0; x < 512; x += step) {
      for (let y = 0; y < 512; y += step) {
        ctx.fillStyle = '#223A4E';
        ctx.fillRect(x + 8, y + 8, step - 16, step - 16);
        ctx.strokeStyle = 'rgba(110, 231, 183, 0.34)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 4, y + 4, step - 8, step - 8);
        ctx.fillStyle = 'rgba(110, 231, 183, 0.55)';
        ctx.fillRect(x + 14, y + 14, 14, 4);
        ctx.fillRect(x + step - 28, y + step - 18, 14, 4);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 6));
  })();

  // 17. Stickman2DPlatformer Mountain & Diagonal Pixel-Star Backdrop
  const stickmanBackdrop = (() => {
    const [canvas, ctx] = makeCanvas(1024, 512);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
    skyGrad.addColorStop(0, '#18333D');
    skyGrad.addColorStop(0.58, '#22474B');
    skyGrad.addColorStop(1, '#26504B');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 1024, 512);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.24)';
    for (let lane = -4; lane < 10; lane++) {
      const startX = lane * 140;
      for (let step = 0; step < 18; step++) {
        const sx = startX + step * 28 + ((lane * 17) % 19);
        const sy = 18 + step * 20;
        if (sx >= 0 && sx < 1024 && sy < 350) {
          ctx.fillRect(sx, sy, 4, 4);
        }
      }
    }

    ctx.fillStyle = '#20423F';
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.lineTo(0, 360);
    ctx.lineTo(130, 325);
    ctx.lineTo(295, 368);
    ctx.lineTo(470, 295);
    ctx.lineTo(665, 355);
    ctx.lineTo(840, 285);
    ctx.lineTo(1024, 342);
    ctx.lineTo(1024, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#29544C';
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.lineTo(0, 412);
    ctx.lineTo(175, 358);
    ctx.lineTo(360, 404);
    ctx.lineTo(545, 342);
    ctx.lineTo(740, 396);
    ctx.lineTo(920, 346);
    ctx.lineTo(1024, 390);
    ctx.lineTo(1024, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1B3838';
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.lineTo(0, 442);
    ctx.lineTo(240, 405);
    ctx.lineTo(510, 448);
    ctx.lineTo(790, 402);
    ctx.lineTo(1024, 442);
    ctx.lineTo(1024, 512);
    ctx.closePath();
    ctx.fill();

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  })();

  // 18. Soft Radial Contact Shadow
  const contactShadow = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    return track(finalizeTexture(canvas, maxAnisotropy, 1, 1));
  })();

  // 19. Doorway Marquee Sign Plaque (with classical brass outer trim)
  const createMarqueeTexture = (game: GameEntry): THREE.CanvasTexture => {
    const [canvas, ctx] = makeCanvas(1024, 320);

    ctx.fillStyle = '#0D1322';
    ctx.fillRect(0, 0, 1024, 320);

    ctx.strokeStyle = game.accentColor;
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 1004, 300);

    ctx.fillStyle = game.accentColor;
    ctx.fillRect(38, 34, 96, 6);

    ctx.fillStyle = game.accentColor;
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.wingCode, 152, 38);

    ctx.fillStyle = '#F8FAFC';
    const titleSize = game.title.length > 16 ? 70 : 84;
    ctx.font = `700 ${titleSize}px "Outfit", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.title, 512, 154, 920);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(game.subtitle, 512, 238, 920);

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  };

  // 20. Parkour Gauntlet Archway Marquee
  const createParkourMarqueeTexture = (): THREE.CanvasTexture => {
    const [canvas, ctx] = makeCanvas(1024, 320);

    ctx.fillStyle = '#140B12';
    ctx.fillRect(0, 0, 1024, 320);

    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 1004, 300);

    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(38, 34, 96, 6);

    ctx.fillStyle = '#FB7185';
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHALLENGE WING', 152, 38);

    ctx.fillStyle = '#FFF1F2';
    ctx.font = '700 82px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Skyline Gauntlet', 512, 154);

    ctx.fillStyle = '#FDBA74';
    ctx.font = '500 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Hard Jump & Run · Beat Your Highscore', 512, 238);

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  };

  // 21. Live Updatable 3D Highscore Monument Board
  const createParkourLeaderboardTexture = (): DynamicSignTexture => {
    const [canvas, ctx] = makeCanvas(640, 440);
    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    track(tex);

    const update = (highscore: number, bestTimeMs: number | null, clears: number) => {
      ctx.fillStyle = '#0D1322';
      ctx.fillRect(0, 0, 640, 440);

      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, 620, 420);

      ctx.fillStyle = '#FB7185';
      ctx.font = '600 24px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GAUNTLET RECORD', 320, 58);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('HIGHSCORE', 320, 126);

      ctx.fillStyle = '#FDE68A';
      ctx.font = '700 86px "JetBrains Mono", monospace';
      ctx.fillText(`${highscore} PTS`, 320, 202);

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(60, 268, 520, 2);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('FASTEST CLEAR', 190, 316);
      ctx.fillText('CLEARS', 470, 316);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '600 38px "JetBrains Mono", monospace';
      ctx.fillText(bestTimeMs !== null ? formatTimeMs(bestTimeMs) : '--:--.--', 190, 372);
      ctx.fillText(String(clears), 470, 372);

      tex.needsUpdate = true;
    };

    update(0, null, 0);
    return { texture: tex, update };
  };

  return {
    atriumMosaic,
    atriumRusticated,
    atriumUpperStone,
    atriumMarble,
    atriumSkylightGlass,
    atriumCrest,
    parkourStone,
    parkourWall,
    timber,
    biolabFloor,
    marioFloor,
    marioBrick,
    marioQuestion,
    spaceshipFloor,
    spaceshipWall,
    stickmanFloor,
    stickmanBackdrop,
    contactShadow,
    createMarqueeTexture,
    createParkourMarqueeTexture,
    createParkourLeaderboardTexture,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
