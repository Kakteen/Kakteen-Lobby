import * as THREE from 'three';
import type { GameEntry } from '../config/games';

export interface DynamicSignTexture {
  texture: THREE.CanvasTexture;
  update: (highscore: number, bestTimeMs: number | null, clears: number) => void;
}

export interface TextureLibrary {
  courtyardStone: THREE.CanvasTexture;
  courtyardWall: THREE.CanvasTexture;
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

  // 1. Courtyard Flagstone Pavement
  const courtyardStone = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#252936';
    ctx.fillRect(0, 0, 512, 512);

    const rows = 4;
    const cols = 4;
    const cellW = 512 / cols;
    const cellH = 512 / rows;
    const shades = ['#343A4A', '#3B4254', '#2F3544', '#40475A', '#363C4D'];

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cellW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cellW + offset;
        const y = r * cellH;
        const shade = shades[(r * 7 + c * 3 + 16) % shades.length];
        ctx.fillStyle = shade;
        ctx.fillRect(x + 4, y + 4, cellW - 8, cellH - 8);

        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x + 4, y + 4, cellW - 8, 5);
        ctx.fillRect(x + 4, y + 4, 5, cellH - 8);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 9, 9));
  })();

  // 2. Courtyard Ashlar Wall
  const courtyardWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#272A36';
    ctx.fillRect(0, 0, 512, 256);
    const rows = 4;
    const cols = 4;
    const w = 512 / cols;
    const h = 256 / rows;
    const stones = ['#3A3F50', '#323747', '#42485B', '#373C4D'];
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (w * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = stones[(r * 5 + c + 12) % stones.length];
        ctx.fillRect(c * w + shift + 3, r * h + 3, w - 6, h - 6);
        ctx.fillStyle = 'rgba(255,235,205,0.04)';
        ctx.fillRect(c * w + shift + 3, r * h + 3, w - 6, 4);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 1));
  })();

  // 3. Warm Cedar Timber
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

  // 4. Biolab Neon Grid Floor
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

  // 5. Mario Grass & Terracotta Checkerboard Floor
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

  // 6. Mario Brick Wall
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

  // 7. Mario Question Block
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

  // 8. Spaceship Deck Plating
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

  // 9. Spaceship Bulkhead Wall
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

  // 10. Stickman2DPlatformer Neon Slate & Mint Grid Floor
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

  // 11. Stickman2DPlatformer Mountain & Diagonal Pixel-Star Backdrop
  const stickmanBackdrop = (() => {
    const [canvas, ctx] = makeCanvas(1024, 512);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, 512);
    skyGrad.addColorStop(0, '#18333D');
    skyGrad.addColorStop(0.58, '#22474B');
    skyGrad.addColorStop(1, '#26504B');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle diagonal star-trail dots across upper sky matching the game screenshot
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

    // Back teal mountain silhouette ridge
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

    // Mid jade mountain silhouette ridge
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

    // Foreground deep teal slope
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

  // 12. Soft Radial Contact Shadow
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

  // 13. Doorway Marquee Sign Plaque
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

  // 12. Parkour Gauntlet Archway Marquee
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

  // 13. Live Updatable 3D Highscore Monument Board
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
    courtyardStone,
    courtyardWall,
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
