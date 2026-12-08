import * as THREE from 'three';

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface HallTexturePack {
  luxuryMarbleFloor: THREE.CanvasTexture;
  hallBanner: THREE.CanvasTexture;
  signPengusaha: THREE.CanvasTexture;
  signKaryawan: THREE.CanvasTexture;
  signPnsGold: THREE.CanvasTexture;
  refreshFonts: () => void;
  dispose: () => void;
}

function paintCorridorSign(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  bgTop: string,
  bgBottom: string,
  borderHex: string,
  textHex: string,
  subHex: string,
  titleSizePx: number,
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, 300);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 300);

  // Outer luxury metallic border
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 748, 280);

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 720, 252);

  // Subtle shadow behind large title for maximum legibility
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.font = `900 ${titleSizePx}px "Nunito", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 386, 128);

  ctx.fillStyle = textHex;
  ctx.fillText(title, 384, 124);

  ctx.fillStyle = subHex;
  ctx.font = '800 32px "Nunito", sans-serif';
  ctx.fillText(subtitle, 384, 224);
}

function paintBanner(ctx: CanvasRenderingContext2D): void {
  const bGrad = ctx.createLinearGradient(0, 0, 1024, 0);
  bGrad.addColorStop(0, '#0b101d');
  bGrad.addColorStop(0.5, '#1e293b');
  bGrad.addColorStop(1, '#0b101d');
  ctx.fillStyle = bGrad;
  ctx.fillRect(0, 0, 1024, 192);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 180, 1024, 12);

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.font = '900 58px "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Karir Yang Cocok Buat Kamu', 514, 100);

  ctx.fillStyle = '#ffffff';
  ctx.fillText('Karir Yang Cocok Buat Kamu', 512, 96);
}

export function createHallTextures(maxAnisotropy: number): HallTexturePack {
  // 1. Luxury Dark Nero-Obsidian Marble Floor with Warm Champagne-Gold Veins (NOT white)
  const floor = makeCanvas(512, 512);
  floor.ctx.fillStyle = '#141926';
  floor.ctx.fillRect(0, 0, 512, 512);

  const step = 128;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const checker = (x / step + y / step) % 2 === 0;
      floor.ctx.fillStyle = checker ? '#1b2234' : '#151b2a';
      floor.ctx.fillRect(x + 2, y + 2, step - 4, step - 4);

      floor.ctx.strokeStyle = checker ? 'rgba(234, 179, 8, 0.20)' : 'rgba(148, 163, 184, 0.14)';
      floor.ctx.lineWidth = 2.2;
      floor.ctx.beginPath();
      floor.ctx.moveTo(x + 12, y + 20);
      floor.ctx.bezierCurveTo(x + 52, y + 58, x + 84, y + 32, x + 116, y + 104);
      floor.ctx.stroke();

      floor.ctx.strokeStyle = 'rgba(250, 204, 21, 0.12)';
      floor.ctx.lineWidth = 1.2;
      floor.ctx.beginPath();
      floor.ctx.moveTo(x + 98, y + 16);
      floor.ctx.lineTo(x + 26, y + 110);
      floor.ctx.stroke();
    }
  }
  floor.ctx.strokeStyle = '#645224';
  floor.ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += step) {
    floor.ctx.beginPath();
    floor.ctx.moveTo(i, 0);
    floor.ctx.lineTo(i, 512);
    floor.ctx.stroke();
    floor.ctx.beginPath();
    floor.ctx.moveTo(0, i);
    floor.ctx.lineTo(512, i);
    floor.ctx.stroke();
  }
  const luxuryMarbleFloor = finalizeTexture(floor.canvas, maxAnisotropy, 6, 8);

  // 2. Grand Luxury Overhead Signboard
  const banner = makeCanvas(1024, 192);
  paintBanner(banner.ctx);
  const hallBanner = finalizeTexture(banner.canvas, maxAnisotropy);

  // 3. Large Career Corridor Signs (Nunito font, #3856B6 Pengusaha, #380071 Karyawan, Gold PNS)
  const cPengusaha = makeCanvas(768, 300);
  const cKaryawan = makeCanvas(768, 300);
  const cPns = makeCanvas(768, 300);

  const drawAllSigns = () => {
    paintCorridorSign(
      cPengusaha.ctx,
      'PENGUSAHA',
      'BOS & VISIONER',
      '#3856B6',
      '#1e3272',
      '#facc15',
      '#ffffff',
      '#dbeafe',
      104,
    );
    paintCorridorSign(
      cKaryawan.ctx,
      'KARYAWAN',
      'PROFESIONAL',
      '#4f0999',
      '#380071',
      '#facc15',
      '#ffffff',
      '#e9d5ff',
      104,
    );
    paintCorridorSign(
      cPns.ctx,
      'PNS',
      'ABDI NEGARA',
      '#fef08a',
      '#b45309',
      '#ffffff',
      '#451a03',
      '#fef9c3',
      142,
    );
  };

  drawAllSigns();

  const signPengusaha = finalizeTexture(cPengusaha.canvas, maxAnisotropy);
  const signKaryawan = finalizeTexture(cKaryawan.canvas, maxAnisotropy);
  const signPnsGold = finalizeTexture(cPns.canvas, maxAnisotropy);

  return {
    luxuryMarbleFloor,
    hallBanner,
    signPengusaha,
    signKaryawan,
    signPnsGold,
    refreshFonts: () => {
      paintBanner(banner.ctx);
      drawAllSigns();
      hallBanner.needsUpdate = true;
      signPengusaha.needsUpdate = true;
      signKaryawan.needsUpdate = true;
      signPnsGold.needsUpdate = true;
    },
    dispose: () => {
      luxuryMarbleFloor.dispose();
      hallBanner.dispose();
      signPengusaha.dispose();
      signKaryawan.dispose();
      signPnsGold.dispose();
    },
  };
}
