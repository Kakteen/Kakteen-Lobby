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
  tavernFloor: THREE.CanvasTexture;
  tavernWall: THREE.CanvasTexture;
  cipherFloor: THREE.CanvasTexture;
  cipherWall: THREE.CanvasTexture;
  fighterFloor: THREE.CanvasTexture;
  fighterWall: THREE.CanvasTexture;
  sunlineRoad: THREE.CanvasTexture;
  sunlineBackdrop: THREE.CanvasTexture;
  gardenTurf: THREE.CanvasTexture;
  libraryWood: THREE.CanvasTexture;
  libraryBooks: THREE.CanvasTexture;
  galleryDamask: THREE.CanvasTexture;
  observatoryDome: THREE.CanvasTexture;
  vaultFloor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  marbleBump: THREE.CanvasTexture;
  marbleRoughness: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  casinoFloor: THREE.CanvasTexture;
  casinoWall: THREE.CanvasTexture;
  casinoTableFelt: THREE.CanvasTexture;
  organFloor: THREE.CanvasTexture;
  organWall: THREE.CanvasTexture;
  berlinStreetFloor: THREE.CanvasTexture;
  berlinFacadeWall: THREE.CanvasTexture;
  berlinCanopySky: THREE.CanvasTexture;
  createMarqueeTexture: (game: GameEntry) => THREE.CanvasTexture;
  createUpperRoomSignTexture: (
    title: string,
    subtitle: string,
    accentColor: string
  ) => THREE.CanvasTexture;
  createGalleryPaintingTexture: (variant: number) => THREE.CanvasTexture;
  createSchafkopfCardTexture: (suit: 'eichel' | 'gras' | 'herz' | 'schellen') => THREE.CanvasTexture;
  createTrashCashNeonTexture: () => THREE.CanvasTexture;
  createParkourMarqueeTexture: () => THREE.CanvasTexture;
  createWardrobeMarqueeTexture: () => THREE.CanvasTexture;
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

    // Wear & dust grain across the floor
    for (let i = 0; i < 900; i++) {
      const gx = (i * 71) % 512;
      const gy = (i * 151) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(34, 26, 18, 0.10)' : 'rgba(220, 208, 188, 0.09)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    const drawTile = (ox: number, oy: number, darkCenter: boolean) => {
      const s = 256;
      const cx = ox + s / 2;
      const cy = oy + s / 2;

      // Warm cream-sandstone tile base + taupe border
      ctx.fillStyle = '#D5C8B6';
      ctx.fillRect(ox + 3, oy + 3, s - 6, s - 6);
      ctx.strokeStyle = '#8F7E68';
      ctx.lineWidth = 5;
      ctx.strokeRect(ox + 7, oy + 7, s - 14, s - 14);

      // Terracotta-rose octagonal/diamond ribbon
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = darkCenter ? '#8F5444' : '#A86A58';
      ctx.fillRect(-74, -74, 148, 148);
      ctx.fillStyle = '#CDC0AD';
      ctx.fillRect(-58, -58, 116, 116);

      // Dark charcoal/slate diamond medallion vs sandstone medallion
      ctx.fillStyle = darkCenter ? '#1E242E' : '#755C4C';
      ctx.fillRect(-40, -40, 80, 80);

      // Crisp warm ivory inset rosette
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#E4D9C8';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Corner terracotta lozenge accents
      ctx.fillStyle = '#6E5042';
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

    return track(finalizeTexture(canvas, maxAnisotropy, 7, 10));
  })();

  // 2. Banded Rusticated Limestone Masonry (Ground-floor Arcade Piers & Walls)
  const atriumRusticated = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#AE9A7E';
    ctx.fillRect(0, 0, 512, 512);

    // Stone grain speckles
    for (let i = 0; i < 700; i++) {
      const gx = (i * 83) % 512;
      const gy = (i * 149) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 32, 20, 0.14)' : 'rgba(200, 186, 162, 0.12)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    const bandCount = 10;
    const bandH = 512 / bandCount;
    for (let i = 0; i < bandCount; i++) {
      const y = i * bandH;
      ctx.fillStyle = i % 2 === 0 ? '#C6B49A' : '#998368';
      ctx.fillRect(0, y + 2, 512, bandH - 4);
      // Highlight & shadow mortar lines
      ctx.fillStyle = 'rgba(255, 246, 232, 0.14)';
      ctx.fillRect(0, y + 2, 512, 4);
      ctx.fillStyle = 'rgba(46, 34, 22, 0.26)';
      ctx.fillRect(0, y + bandH - 5, 512, 5);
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
    ctx.fillStyle = '#E8E3DA';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle crystalline grain across the whole slab
    for (let i = 0; i < 1200; i++) {
      const gx = (i * 97) % 512;
      const gy = (i * 163) % 512;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(60, 52, 42, 0.05)' : 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Deep, varied marble veins (multiple layers of flowing bezier strokes)
    const veinLayers = [
      { color: 'rgba(130, 114, 96, 0.30)', width: 3.2 },
      { color: 'rgba(175, 152, 128, 0.22)', width: 2.0 },
      { color: 'rgba(92, 76, 62, 0.18)', width: 1.4 },
      { color: 'rgba(210, 198, 182, 0.28)', width: 1.6 },
    ];
    for (let i = 0; i < 22; i++) {
      const y0 = (i * 37) % 512;
      for (const layer of veinLayers) {
        ctx.strokeStyle = layer.color;
        ctx.lineWidth = layer.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.bezierCurveTo(90, y0 + 30, 260, y0 - 26, 512, (y0 + 14) % 512);
        ctx.stroke();
      }
    }

    // Soft polishing highlights
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, 'rgba(255,255,255,0.10)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    grad.addColorStop(1, 'rgba(255,255,255,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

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
    ctx.fillStyle = '#A08F78';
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
        ctx.fillStyle = 'rgba(255,250,240,0.3)';
        ctx.fillRect(x + 4, y + 4, cellW - 8, 5);
        ctx.fillStyle = 'rgba(92,72,48,0.22)';
        ctx.fillRect(x + 4, y + cellH - 9, cellW - 8, 5);
      }
    }

    // Natural travertine pores, mineral speckles, and subtle Aegean coastal moss/lichen flecks
    for (let i = 0; i < 1600; i++) {
      const gx = (i * 89 + 13) % 512;
      const gy = (i * 157 + 29) % 512;
      ctx.fillStyle =
        i % 19 === 0
          ? 'rgba(94, 118, 72, 0.14)'
          : i % 3 === 0
          ? 'rgba(58, 44, 30, 0.11)'
          : 'rgba(255, 250, 240, 0.10)';
      ctx.fillRect(gx, gy, 2 + (i % 3), 1 + (i % 2));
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

  // 17B. Kartlstubn Bavarian Honey-Oak Wirtshaus Wide-Plank Floor
  const tavernFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#6B4223';
    ctx.fillRect(0, 0, 512, 512);

    const plankH = 64;
    const tones = ['#7A4B28', '#683F20', '#85532D', '#704423'];
    for (let row = 0; row < 8; row++) {
      const y = row * plankH;
      const stagger = (row % 2) * 160;
      for (let col = -1; col < 3; col++) {
        const x = col * 256 + stagger;
        ctx.fillStyle = tones[(row * 3 + col + 8) % tones.length];
        ctx.fillRect(x + 2, y + 2, 252, plankH - 4);
        // Subtle timber grain streaks
        ctx.fillStyle = 'rgba(42, 20, 8, 0.22)';
        ctx.fillRect(x + 6, y + 14, 240, 2);
        ctx.fillRect(x + 12, y + 36, 224, 2);
        ctx.fillStyle = 'rgba(218, 165, 110, 0.16)';
        ctx.fillRect(x + 4, y + 24, 244, 2);
      }
      ctx.fillStyle = '#3B2210';
      ctx.fillRect(0, y + plankH - 2, 512, 2);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 6));
  })();

  // 17C. Kartlstubn Bavarian Rautenflagge Diamond Wall + Oak Wainscot
  const tavernWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    // Warm cream lime plaster background
    ctx.fillStyle = '#EFE9DD';
    ctx.fillRect(0, 0, 512, 512);

    // Classic tilted Bavarian blue-and-white lozenge band on upper half
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 512, 300);
    ctx.clip();
    const dx = 64;
    const dy = 48;
    for (let row = -2; row < 10; row++) {
      for (let col = -2; col < 12; col++) {
        if ((row + col) % 2 === 0) {
          const cx = col * dx + (row % 2) * (dx * 0.5) + row * 12;
          const cy = row * dy;
          ctx.fillStyle = '#1D8FE1';
          ctx.beginPath();
          ctx.moveTo(cx, cy - dy * 0.52);
          ctx.lineTo(cx + dx * 0.52, cy);
          ctx.lineTo(cx, cy + dy * 0.52);
          ctx.lineTo(cx - dx * 0.52, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    ctx.restore();

    // Rich dark-oak chair rail & lower wood wainscot paneling
    ctx.fillStyle = '#4B2C16';
    ctx.fillRect(0, 294, 512, 22);
    ctx.fillStyle = '#8B5A2B';
    ctx.fillRect(0, 298, 512, 6);

    ctx.fillStyle = '#5C371C';
    ctx.fillRect(0, 316, 512, 196);
    for (let p = 0; p < 4; p++) {
      const px = p * 128 + 12;
      ctx.fillStyle = '#6E4323';
      ctx.fillRect(px, 332, 104, 162);
      ctx.strokeStyle = '#3B210F';
      ctx.lineWidth = 4;
      ctx.strokeRect(px, 332, 104, 162);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 3, 1));
  })();

  // 17D. CipherMesh Dark Obsidian Hex-Node P2P Mesh Floor
  const cipherFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#060D12';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(16, 185, 129, 0.24)';
    ctx.lineWidth = 2;
    const r = 48;
    const hStep = r * 1.5;
    const vStep = r * Math.sqrt(3);
    for (let col = -1; col <= 8; col++) {
      for (let row = -1; row <= 8; row++) {
        const cx = col * hStep;
        const cy = row * vStep + (col % 2 === 0 ? 0 : vStep / 2);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        if ((row + col) % 3 === 0) {
          ctx.fillStyle = 'rgba(6, 182, 212, 0.35)';
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 5));
  })();

  // 17E. CipherMesh Smoked Titanium Wall with Encrypted Emerald Circuit Traces
  const cipherWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#091119';
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = '#101C28';
    ctx.fillRect(14, 14, 232, 228);
    ctx.fillRect(266, 14, 232, 228);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 232, 228);
    ctx.strokeRect(266, 14, 232, 228);

    // Subtle hex circuit busses & cyan/emerald node dots
    for (let i = 0; i < 6; i++) {
      const x = 36 + i * 38;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(16, 185, 129, 0.55)' : 'rgba(6, 182, 212, 0.45)';
      ctx.beginPath();
      ctx.moveTo(x, 28);
      ctx.lineTo(x, 120 + (i % 3) * 26);
      ctx.lineTo(x + 16, 140 + (i % 3) * 26);
      ctx.lineTo(x + 16, 228);
      ctx.stroke();

      ctx.fillStyle = i % 2 === 0 ? '#10B981' : '#22D3EE';
      ctx.fillRect(x - 3, 28, 6, 6);
      ctx.fillRect(x + 244, 40 + i * 28, 12, 4);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 1));
  })();

  // 17F. Stickman Fighter Charcoal & Crimson Tatami Dojo Mat Floor
  const fighterFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#151218';
    ctx.fillRect(0, 0, 512, 512);

    const tile = 128;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const x = c * tile;
        const y = r * tile;
        const alt = (r + c) % 2 === 0;
        ctx.fillStyle = alt ? '#1D1820' : '#241D26';
        ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 6, y + 6, tile - 12, tile - 12);
        // Subtle woven tatami texture grain
        ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
        for (let k = 16; k < tile - 12; k += 16) {
          if (alt) ctx.fillRect(x + 10, y + k, tile - 20, 2);
          else ctx.fillRect(x + k, y + 10, 2, tile - 20);
        }
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 5));
  })();

  // 17G. Stickman Fighter Crimson Arena Steel Panel Wall
  const fighterWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#180E12';
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = '#2B1319';
    ctx.fillRect(14, 14, 232, 228);
    ctx.fillRect(266, 14, 232, 228);

    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, 232, 228);
    ctx.strokeRect(266, 14, 232, 228);

    // Lower amber kickband & diagonal arena chevron accents
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, 212, 512, 10);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(36 + i * 52, 42, 20, 144);
      ctx.fillRect(288 + i * 52, 42, 20, 144);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 3, 1));
  })();

  // 17H. Sunline Drift Warm Sunset Asphalt & Apex Marking Floor
  const sunlineRoad = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#232028';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle warm sun-baked aggregate speckles
    for (let i = 0; i < 420; i++) {
      const rx = (i * 73) % 512;
      const ry = (i * 137) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(251, 146, 60, 0.08)' : 'rgba(255, 255, 255, 0.04)';
      ctx.fillRect(rx, ry, 3, 3);
    }

    // Coastal shoulder curb strips & double golden center dash lines
    ctx.fillStyle = '#FB923C';
    ctx.fillRect(18, 0, 12, 512);
    ctx.fillRect(482, 0, 12, 512);

    ctx.fillStyle = '#FDE68A';
    for (let y = 16; y < 512; y += 96) {
      ctx.fillRect(244, y, 10, 54);
      ctx.fillRect(260, y, 10, 54);
    }

    // Subtle curved rubber drift skid arcs
    ctx.strokeStyle = 'rgba(12, 10, 14, 0.45)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(120, 256, 200, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(146, 256, 200, -0.7, 0.7);
    ctx.stroke();

    return track(finalizeTexture(canvas, maxAnisotropy, 3, 4));
  })();

  // 17I. Sunline Drift Golden-Hour Pacific Coastal Horizon Wall
  const sunlineBackdrop = (() => {
    const [canvas, ctx] = makeCanvas(512, 256);
    const sky = ctx.createLinearGradient(0, 0, 0, 175);
    sky.addColorStop(0, '#1E1B4B');
    sky.addColorStop(0.45, '#BE185D');
    sky.addColorStop(0.82, '#F97316');
    sky.addColorStop(1, '#FDE047');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 175);

    // Warm sunset disk
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(256, 134, 46, 0, Math.PI * 2);
    ctx.fill();

    // Horizon stripe blinds (retro synth-sunset coastal vibe)
    ctx.fillStyle = '#F97316';
    ctx.fillRect(202, 144, 108, 4);
    ctx.fillRect(206, 154, 100, 5);
    ctx.fillRect(210, 165, 92, 6);

    // Shimmering Pacific ocean band & golden sun reflection
    const sea = ctx.createLinearGradient(0, 175, 0, 256);
    sea.addColorStop(0, '#0F3D5E');
    sea.addColorStop(1, '#081C2E');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 175, 512, 81);

    ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
    for (let y = 180; y < 248; y += 8) {
      const w = Math.max(12, 92 - (y - 175) * 1.1);
      ctx.fillRect(256 - w / 2, y, w, 3);
    }

    // Coastal cliff silhouette & palm fronds
    ctx.fillStyle = '#181224';
    ctx.beginPath();
    ctx.moveTo(0, 176);
    ctx.lineTo(85, 148);
    ctx.lineTo(148, 176);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(0, 173, 512, 5);

    return track(finalizeTexture(canvas, maxAnisotropy, 1, 1));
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
    ctx.fillText('Extreme Jump & Run · 22 Stages · Highscore', 512, 238);

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  };

  // 20B. Atelier Wardrobe Dressing Room Marquee
  const createWardrobeMarqueeTexture = (): THREE.CanvasTexture => {
    const [canvas, ctx] = makeCanvas(1024, 320);

    ctx.fillStyle = '#18110B';
    ctx.fillRect(0, 0, 1024, 320);

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 1004, 300);

    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(38, 34, 96, 6);

    ctx.fillStyle = '#FBBF24';
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('CUSTOMIZATION SALON', 152, 38);

    ctx.fillStyle = '#FFFBEB';
    ctx.font = '700 82px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Atelier Wardrobe', 512, 154);

    ctx.fillStyle = '#FCD34D';
    ctx.font = '500 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Skins · Hats · Capes & Wings', 512, 238);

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

  // 22. Conservatory Garden Moss, Clover & Lush Turf
  const gardenTurf = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#254A2E';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) {
      const sx = (i * 59 + 11) % 256;
      const sy = (i * 113 + 23) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(38, 26, 16, 0.28)' : 'rgba(28, 62, 34, 0.35)';
      ctx.fillRect(sx, sy, 5, 5);
    }
    for (let i = 0; i < 1400; i++) {
      const gx = (i * 73 + 7) % 256;
      const gy = (i * 137 + 19) % 256;
      ctx.fillStyle =
        i % 5 === 0
          ? '#4E8654'
          : i % 4 === 0
          ? '#3F7648'
          : i % 3 === 0
          ? '#2F6239'
          : '#1E4026';
      ctx.fillRect(gx, gy, 2, 4 + (i % 4));
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 3, 2));
  })();

  // 23. Library Walnut Wood Paneling
  const libraryWood = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#3B2318';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(22, 10, 4, 0.34)' : 'rgba(98, 60, 38, 0.22)';
      ctx.fillRect(0, i * 8, 256, 4);
    }
    ctx.strokeStyle = '#24140D';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 236, 236);
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 2));
  })();

  // 24. Library Gilt-Spined Bookshelves
  const libraryBooks = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#1E110B';
    ctx.fillRect(0, 0, 512, 512);
    const palette = ['#7F1D1D', '#1E3A5F', '#14532D', '#78350F', '#4C1D95', '#831843', '#365314'];
    const rows = 5;
    const rowH = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      let bx = 10;
      let idx = r * 17;
      while (bx < 496) {
        const bw = 12 + ((idx * 13) % 14);
        const bh = rowH - 22 - ((idx * 7) % 16);
        const color = palette[(idx * 5 + r) % palette.length];
        ctx.fillStyle = color;
        ctx.fillRect(bx, y + rowH - 12 - bh, bw - 1, bh);
        ctx.fillStyle = '#D4AF37';
        ctx.fillRect(bx + 2, y + rowH - 12 - bh + 8, bw - 5, 2);
        ctx.fillRect(bx + 2, y + rowH - 24, bw - 5, 2);
        bx += bw;
        idx++;
      }
      ctx.fillStyle = '#4A2B1B';
      ctx.fillRect(0, y + rowH - 12, 512, 12);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 1));
  })();

  // 25. Art Gallery Burgundy Damask Wall
  const galleryDamask = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#4D1B24';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(218, 175, 108, 0.14)';
    ctx.lineWidth = 3;
    for (let x = 32; x < 256; x += 64) {
      for (let y = 32; y < 256; y += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y - 22);
        ctx.lineTo(x + 16, y);
        ctx.lineTo(x, y + 22);
        ctx.lineTo(x - 16, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 2));
  })();

  // 26. Celestial Observatory Star-Dome & Golden Meridian Grid
  const observatoryDome = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 340);
    grad.addColorStop(0, '#16254A');
    grad.addColorStop(1, '#091126');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(212, 175, 85, 0.25)';
    ctx.lineWidth = 2;
    for (const r of [75, 145, 215]) {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.lineTo(256 + Math.cos(ang) * 250, 256 + Math.sin(ang) * 250);
      ctx.stroke();
    }
    for (let s = 0; s < 160; s++) {
      const sx = (s * 97 + 31) % 512;
      const sy = (s * 173 + 53) % 512;
      ctx.fillStyle = s % 7 === 0 ? '#FDE68A' : 'rgba(226, 232, 240, 0.85)';
      ctx.fillRect(sx, sy, s % 9 === 0 ? 4 : 2, s % 9 === 0 ? 4 : 2);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 1, 1));
  })();

  // 27. Treasury Vault Emerald-Slate Marble Inlay Floor
  const vaultFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#151B24';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 128) {
      for (let y = 0; y < 512; y += 128) {
        ctx.fillStyle = ((x + y) / 128) % 2 === 0 ? '#1C2632' : '#122923';
        ctx.fillRect(x + 4, y + 4, 120, 120);
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 12, y + 12, 104, 104);
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 3, 4));
  })();

  // 28. Classical Upper-Room Brass Doorway Plaque
  const createUpperRoomSignTexture = (
    title: string,
    subtitle: string,
    accentColor: string
  ): THREE.CanvasTexture => {
    const [canvas, ctx] = makeCanvas(1024, 280);
    ctx.fillStyle = '#181410';
    ctx.fillRect(0, 0, 1024, 280);
    ctx.strokeStyle = '#C99E48';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 1004, 260);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 976, 232);

    ctx.fillStyle = '#F5E6C8';
    ctx.font = '700 72px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 512, 114, 920);

    ctx.fillStyle = accentColor;
    ctx.font = '500 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtitle, 512, 198, 900);

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  };

  // 29. Curated Canvas Artworks for the 1st-Floor Art Gallery
  const createGalleryPaintingTexture = (variant: number): THREE.CanvasTexture => {
    const [canvas, ctx] = makeCanvas(512, 384);
    const v = variant % 5;

    if (v === 0) {
      // Hinged Secret Blueprint of the Lobby Atrium (contains subtle passage diagram clue!)
      ctx.fillStyle = '#0F223D';
      ctx.fillRect(0, 0, 512, 384);
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.25)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 384);
        ctx.stroke();
      }
      for (let y = 0; y <= 384; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#93C5FD';
      ctx.lineWidth = 5;
      ctx.strokeRect(64, 52, 384, 112);
      ctx.strokeRect(64, 220, 384, 112);
      ctx.strokeStyle = '#FDE047';
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(210, 164, 92, 56);
      ctx.setLineDash([]);
      ctx.fillStyle = '#FDE047';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ATRIUM WEST PASSAGE · SECRET PLAN', 256, 36);
    } else if (v === 1) {
      // Aegean Parthenon Sunset Landscape
      const g = ctx.createLinearGradient(0, 0, 0, 384);
      g.addColorStop(0, '#F59E0B');
      g.addColorStop(0.55, '#F472B6');
      g.addColorStop(1, '#1E3A8A');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 384);
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(360, 145, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(90, 210, 210, 22);
      for (let c = 0; c < 6; c++) ctx.fillRect(102 + c * 35, 130, 14, 80);
      ctx.beginPath();
      ctx.moveTo(80, 130);
      ctx.lineTo(310, 130);
      ctx.lineTo(195, 92);
      ctx.closePath();
      ctx.fill();
    } else if (v === 2) {
      // Neon Biolab Study
      ctx.fillStyle = '#071422';
      ctx.fillRect(0, 0, 512, 384);
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(256, 192, 110, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(256, 192, 64, 0, Math.PI * 2);
      ctx.stroke();
    } else if (v === 3) {
      // Orbital Horizon
      const g = ctx.createLinearGradient(0, 0, 512, 384);
      g.addColorStop(0, '#0F172A');
      g.addColorStop(1, '#312E81');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 384);
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(256, 192, 82, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(276, 180, 74, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Conservatory Fountain Study
      const g = ctx.createLinearGradient(0, 0, 0, 384);
      g.addColorStop(0, '#BAE6FD');
      g.addColorStop(1, '#166534');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 384);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(156, 240, 200, 44);
      ctx.fillRect(236, 150, 40, 90);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(256, 128, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  };

  // 30. Oversized Bavarian Schafkopf Playing Card Faces for Kartlstubn
  const createSchafkopfCardTexture = (
    suit: 'eichel' | 'gras' | 'herz' | 'schellen'
  ): THREE.CanvasTexture => {
    const [canvas, ctx] = makeCanvas(256, 384);
    ctx.fillStyle = '#FBF6EA';
    ctx.fillRect(0, 0, 256, 384);

    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 232, 360);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 212, 340);

    const suitInfo: Record<
      'eichel' | 'gras' | 'herz' | 'schellen',
      { color: string; symbol: string; title: string }
    > = {
      eichel: { color: '#78350F', symbol: '♣', title: 'EICHEL' },
      gras: { color: '#15803D', symbol: '♠', title: 'GRAS' },
      herz: { color: '#DC2626', symbol: '♥', title: 'HERZ' },
      schellen: { color: '#D97706', symbol: '♦', title: 'SCHELLEN' },
    };
    const info = suitInfo[suit];

    ctx.fillStyle = info.color;
    ctx.font = '700 40px "Outfit", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('O', 34, 34);

    ctx.font = '700 128px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(info.symbol, 128, 184);

    ctx.font = '700 24px "JetBrains Mono", monospace';
    ctx.fillText(info.title, 128, 312);

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  };

  // 31. Procedural Micro-Detail Bump & Roughness Maps (Linear NoColorSpace)
  const stoneBump = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 73 + 11) % 256;
      const y = (i * 139 + 29) % 256;
      const v = 105 + ((i * 37) % 58);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2 + (i % 3), 1 + (i % 2));
    }
    ctx.strokeStyle = '#484848';
    ctx.lineWidth = 3;
    for (let y = 0; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
      const offset = (y / 64) % 2 === 0 ? 0 : 64;
      for (let x = offset; x < 256; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 64);
        ctx.stroke();
      }
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 3, 3, false));
  })();

  const marbleBump = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#929292';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(210, 210, 210, 0.35)';
    ctx.lineWidth = 2;
    for (let v = 0; v < 8; v++) {
      ctx.beginPath();
      ctx.moveTo(0, (v * 34) % 256);
      ctx.bezierCurveTo(85, ((v * 57) % 256), 170, ((v * 93) % 256), 256, ((v * 34 + 40) % 256));
      ctx.stroke();
    }
    ctx.strokeStyle = '#585858';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 126);
    ctx.strokeRect(129, 129, 126, 126);
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 4, false));
  })();

  const marbleRoughness = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#626262'; // polished ~0.38 roughness base
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = (i * 89) % 256;
      const y = (i * 149) % 256;
      const v = 80 + (i % 45);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 4, 2);
    }
    // Matte grout seams
    ctx.strokeStyle = '#C8C8C8';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    return track(finalizeTexture(canvas, maxAnisotropy, 4, 4, false));
  })();

  const woodBump = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      const v = 108 + ((y * 19) % 42);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, 256, 2);
    }
    ctx.fillStyle = '#4A4A4A';
    for (let y = 0; y < 256; y += 64) {
      ctx.fillRect(0, y, 256, 2);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 2, false));
  })();

  const asphaltBump = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#7E7E7E';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3200; i++) {
      const x = (i * 61 + 7) % 256;
      const y = (i * 113 + 19) % 256;
      const v = 85 + ((i * 53) % 90);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 5, 5, false));
  })();

  const barkBump = (() => {
    const [canvas, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#7A7A7A';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 6) {
      const ridge = 92 + ((x * 29) % 72);
      ctx.fillStyle = `rgb(${ridge},${ridge},${ridge})`;
      ctx.fillRect(x, 0, 4, 256);
    }
    for (let i = 0; i < 900; i++) {
      const bx = (i * 53 + 9) % 256;
      const by = (i * 127 + 17) % 256;
      const v = i % 2 === 0 ? 48 : 178;
      ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
      ctx.fillRect(bx, by, 3, 14 + (i % 18));
    }
    return track(finalizeTexture(canvas, maxAnisotropy, 2, 3, false));
  })();

  // 32. Trash Cash Casino — Street Gambling Wet Asphalt, Alley Brick, Felt & Neon Marquee
  const casinoFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#181A20';
    ctx.fillRect(0, 0, 512, 512);

    // Aggregate street grit & rain-puddle sheen patches
    for (let i = 0; i < 2400; i++) {
      const x = (i * 83 + 17) % 512;
      const y = (i * 179 + 41) % 512;
      ctx.fillStyle =
        i % 7 === 0
          ? 'rgba(250, 204, 21, 0.08)'
          : i % 5 === 0
          ? 'rgba(236, 72, 153, 0.07)'
          : i % 2 === 0
          ? 'rgba(255, 255, 255, 0.05)'
          : 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
    }

    // Faded yellow street-line & chalked alley craps/betting markings
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
    ctx.lineWidth = 4;
    ctx.setLineDash([22, 18]);
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.stroke();
    ctx.setLineDash([]);

    // Scattered crumpled cash scraps & bottle caps
    for (let b = 0; b < 14; b++) {
      const bx = (b * 137 + 40) % 480;
      const by = (b * 211 + 30) % 480;
      ctx.fillStyle = b % 3 === 0 ? 'rgba(74, 222, 128, 0.35)' : 'rgba(250, 204, 21, 0.32)';
      ctx.fillRect(bx, by, 10, 5);
    }

    return track(finalizeTexture(canvas, maxAnisotropy, 4, 5));
  })();

  const casinoWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#241817';
    ctx.fillRect(0, 0, 512, 512);

    // Mortar base
    ctx.fillStyle = '#140F12';
    ctx.fillRect(0, 0, 512, 512);

    const rowH = 32;
    const colW = 64;
    for (let r = 0; r < 16; r++) {
      const offset = (r % 2) * (colW / 2);
      for (let c = -1; c < 9; c++) {
        const bx = c * colW + offset;
        const by = r * rowH;
        const shade = ((r * 13 + c * 7) % 5) * 6;
        ctx.fillStyle = `rgb(${68 + shade}, ${34 + Math.floor(shade * 0.5)}, ${32 + Math.floor(shade * 0.4)})`;
        ctx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);
      }
    }

    // Bottom damp alley grime gradient
    const grime = ctx.createLinearGradient(0, 320, 0, 512);
    grime.addColorStop(0, 'rgba(10, 12, 16, 0)');
    grime.addColorStop(1, 'rgba(10, 12, 16, 0.72)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 320, 512, 192);

    // Subtle street-casino graffiti stencil ("$$$" & "ALL IN")
    ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
    ctx.font = '800 54px "Outfit", sans-serif';
    ctx.fillText('$$$', 54, 210);
    ctx.fillStyle = 'rgba(236, 72, 153, 0.22)';
    ctx.font = '800 36px "Outfit", sans-serif';
    ctx.fillText('ALL IN', 290, 145);

    return track(finalizeTexture(canvas, maxAnisotropy, 4, 2));
  })();

  const casinoTableFelt = (() => {
    const [canvas, ctx] = makeCanvas(512, 256);
    ctx.fillStyle = '#0D4A2E';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 484, 228);
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, 456, 200);

    // Chalk betting boxes
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.strokeRect(52 + i * 144, 54, 120, 148);
    }

    ctx.fillStyle = '#FDE047';
    ctx.font = '800 28px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PASS · CASH', 112, 128);
    ctx.fillText('7 / 11', 256, 128);
    ctx.fillText('DOUBLE', 400, 128);

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  })();

  const createTrashCashNeonTexture = (): THREE.CanvasTexture => {
    const [canvas, ctx] = makeCanvas(1024, 320);
    const bg = ctx.createLinearGradient(0, 0, 1024, 320);
    bg.addColorStop(0, '#160B1E');
    bg.addColorStop(0.5, '#1F122B');
    bg.addColorStop(1, '#140B18');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 320);

    // Marquee double neon border
    ctx.strokeStyle = '#EC4899';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 292);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, 968, 264);

    // Marquee bulbs around perimeter
    for (let bx = 48; bx <= 976; bx += 42) {
      for (const by of [21, 299]) {
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#FACC15';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#FEF08A';
    ctx.font = '900 84px "Outfit", sans-serif';
    ctx.fillText('TRASH CASH CASINO', 512, 134, 900);

    ctx.shadowColor = '#EC4899';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#F472B6';
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillText('BACK-ALLEY DICE · HIGH STAKES · CASH OUT', 512, 232, 880);
    ctx.shadowBlur = 0;

    const tex = finalizeTexture(canvas, maxAnisotropy, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return track(tex);
  };

  // Oakbridge Organhaendler-Simulator Surgical Slate Floor
  const organFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#151c24';
    ctx.fillRect(0, 0, 512, 512);

    const tileSize = 128;
    for (let y = 0; y < 512; y += tileSize) {
      for (let x = 0; x < 512; x += tileSize) {
        const alt = ((x / tileSize) + (y / tileSize)) % 2 === 0;
        ctx.fillStyle = alt ? '#1a232e' : '#161e28';
        ctx.fillRect(x + 2, y + 2, tileSize - 4, tileSize - 4);
        ctx.strokeStyle = '#0d131a';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, tileSize - 3, tileSize - 3);
      }
    }

    // Brushed stainless drainage slot & floor scuffs
    ctx.fillStyle = '#2c3947';
    ctx.fillRect(0, 248, 512, 16);
    ctx.fillStyle = '#090e14';
    for (let gx = 10; gx < 504; gx += 20) {
      ctx.fillRect(gx, 251, 12, 10);
    }

    // Subtle bio-clinical specular speckles & crimson trace
    for (let i = 0; i < 650; i++) {
      const px = (i * 89) % 512;
      const py = (i * 157) % 512;
      ctx.fillStyle = i % 19 === 0 ? 'rgba(185, 28, 28, 0.16)' : 'rgba(148, 163, 184, 0.08)';
      ctx.fillRect(px, py, 2, 2);
    }

    return track(finalizeTexture(canvas, maxAnisotropy, 4, 5));
  })();

  // Oakbridge Bunker Reinforced Wall with Hazard Dado & Stencil
  const organWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#202934';
    ctx.fillRect(0, 0, 512, 512);

    // Lower dark steel wainscot
    ctx.fillStyle = '#141a22';
    ctx.fillRect(0, 320, 512, 192);

    // Vertical panel ribs & rivets
    for (let x = 0; x < 512; x += 128) {
      ctx.fillStyle = '#11161d';
      ctx.fillRect(x, 0, 5, 512);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x + 5, 0, 2, 512);
      for (let ry = 28; ry < 500; ry += 56) {
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(x + 14, ry, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Yellow/black industrial hazard stripe band at dado height
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 304, 512, 26);
    ctx.clip();
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 304, 512, 26);
    ctx.fillStyle = '#111827';
    for (let sx = -40; sx < 560; sx += 36) {
      ctx.beginPath();
      ctx.moveTo(sx, 330);
      ctx.lineTo(sx + 18, 330);
      ctx.lineTo(sx + 36, 304);
      ctx.lineTo(sx + 18, 304);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Subtle Oakbridge sector stencil
    ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('OAKBRIDGE · KRYO-SEKTOR IV', 24, 286);

    return track(finalizeTexture(canvas, maxAnisotropy, 3, 1));
  })();

  // Silvester in Berlin: Snowy Wet Cobblestone & Asphalt Street
  const berlinStreetFloor = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#2d3544';
    ctx.fillRect(0, 0, 512, 512);

    // Granite Berlin Kopfsteinpflaster courses
    const rowH = 32;
    for (let row = 0; row < 16; row++) {
      const y = row * rowH;
      const offset = (row % 2) * 24;
      for (let x = -24; x < 512; x += 48) {
        const shade = ((row * 7 + x) % 3) * 8;
        ctx.fillStyle = `rgb(${56 + shade}, ${64 + shade}, ${78 + shade})`;
        ctx.fillRect(x + offset + 2, y + 2, 44, rowH - 4);
      }
    }

    // Wet icy sheen & slushy snow patches
    for (let i = 0; i < 18; i++) {
      const sx = (i * 137) % 480;
      const sy = (i * 193) % 480;
      const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, 48 + (i % 3) * 18);
      if (i % 2 === 0) {
        g.addColorStop(0, 'rgba(226, 232, 240, 0.48)');
        g.addColorStop(1, 'rgba(226, 232, 240, 0)');
      } else {
        g.addColorStop(0, 'rgba(96, 165, 250, 0.22)');
        g.addColorStop(1, 'rgba(15, 23, 42, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, 68, 0, Math.PI * 2);
      ctx.fill();
    }

    return track(finalizeTexture(canvas, maxAnisotropy, 3, 4));
  })();

  // Silvester in Berlin: Altbau Kiez Brick & Plaster Facade with Warm Lit Windows
  const berlinFacadeWall = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#333b4d';
    ctx.fillRect(0, 0, 512, 512);

    // Brick courses
    for (let y = 0; y < 340; y += 18) {
      const off = ((y / 18) % 2) * 22;
      for (let x = -22; x < 512; x += 44) {
        ctx.fillStyle = (x + y) % 5 === 0 ? '#4b3f46' : '#3d3743';
        ctx.fillRect(x + off + 1, y + 1, 41, 15);
      }
    }

    // Lower rusticated Berlin Altbau plaster sockel
    ctx.fillStyle = '#252c38';
    ctx.fillRect(0, 340, 512, 172);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 336, 512, 8);

    // Glowing New Year's Eve apartment windows
    for (const wx of [62, 182, 310, 426]) {
      for (const wy of [48, 178]) {
        const lit = (wx + wy) % 3 !== 0;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(wx - 4, wy - 4, 64, 92);
        ctx.fillStyle = lit ? '#fbbf24' : '#334155';
        ctx.fillRect(wx, wy, 56, 84);
        if (lit) {
          ctx.fillStyle = 'rgba(254, 240, 138, 0.5)';
          ctx.fillRect(wx + 4, wy + 4, 48, 76);
        }
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(wx + 26, wy, 4, 84);
        ctx.fillRect(wx, wy + 38, 56, 4);
      }
    }

    // Ground-level Spätkauf / U-Bahn Kiez neon strip accent
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(38, 368, 190, 42);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(38, 368, 190, 42);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 22px "Outfit", sans-serif';
    ctx.fillText('SPÄTI · KIEZ 24H', 50, 396);

    return track(finalizeTexture(canvas, maxAnisotropy, 2, 1));
  })();

  // Silvester in Berlin: Midnight Sky & Fernsehturm Sparkler Canopy
  const berlinCanopySky = (() => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#070b18');
    sky.addColorStop(0.55, '#111a33');
    sky.addColorStop(1, '#1e2948');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 512);

    // Winter stars & drifting snow specks
    for (let i = 0; i < 160; i++) {
      const sx = (i * 97) % 512;
      const sy = (i * 173) % 512;
      const r = i % 7 === 0 ? 2.1 : 1.1;
      ctx.fillStyle = i % 9 === 0 ? '#fde68a' : 'rgba(241, 245, 249, 0.72)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant firework halos baked softly into night sky
    for (const [fx, fy, col] of [
      [140, 170, 'rgba(250, 204, 21, 0.25)'],
      [360, 220, 'rgba(244, 114, 182, 0.22)'],
      [250, 360, 'rgba(56, 189, 248, 0.22)'],
    ] as Array<[number, number, string]>) {
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, 74);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, fy, 74, 0, Math.PI * 2);
      ctx.fill();
    }

    return track(finalizeTexture(canvas, maxAnisotropy, 1, 1));
  })();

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
    tavernFloor,
    tavernWall,
    cipherFloor,
    cipherWall,
    fighterFloor,
    fighterWall,
    sunlineRoad,
    sunlineBackdrop,
    gardenTurf,
    libraryWood,
    libraryBooks,
    galleryDamask,
    observatoryDome,
    vaultFloor,
    contactShadow,
    stoneBump,
    marbleBump,
    marbleRoughness,
    woodBump,
    asphaltBump,
    barkBump,
    casinoFloor,
    casinoWall,
    casinoTableFelt,
    organFloor,
    organWall,
    berlinStreetFloor,
    berlinFacadeWall,
    berlinCanopySky,
    createMarqueeTexture,
    createUpperRoomSignTexture,
    createGalleryPaintingTexture,
    createSchafkopfCardTexture,
    createTrashCashNeonTexture,
    createParkourMarqueeTexture,
    createWardrobeMarqueeTexture,
    createParkourLeaderboardTexture,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
