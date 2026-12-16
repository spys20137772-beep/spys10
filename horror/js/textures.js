// Procedural PBR texture sets (albedo / normal / roughness), tileable.
// If real scans exist in assets/textures/<name>/ (color.jpg, normal.jpg, rough.jpg),
// those are used instead — see ASSETS.md.
import * as THREE from 'three';

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
  const y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// u,v in [0,1); fx,fy integer base frequencies -> tileable
function fbm(u, v, fx, fy, oct, s) {
  let sum = 0, amp = 0.5, norm = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(u * fx * f, v * fy * f, fx * f, fy * f, s + i * 31);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return sum / norm;
}
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function build(size, fn, normalStrength) {
  const n = size * size;
  const col = new Uint8Array(n * 4), rough = new Uint8Array(n * 4), nor = new Uint8Array(n * 4);
  const hgt = new Float32Array(n);
  const o = { r: 0, g: 0, b: 0, h: 0, ro: 0.8 };
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      fn(u, v, o);
      const i = y * size + x, k = i * 4;
      col[k] = clamp(o.r) * 255; col[k + 1] = clamp(o.g) * 255; col[k + 2] = clamp(o.b) * 255; col[k + 3] = 255;
      const r8 = clamp(o.ro) * 255;
      rough[k] = r8; rough[k + 1] = r8; rough[k + 2] = r8; rough[k + 3] = 255;
      hgt[i] = o.h;
    }
  }
  const s = normalStrength * size / 512;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xl = (x - 1 + size) % size, xr = (x + 1) % size, yu = (y - 1 + size) % size, yd = (y + 1) % size;
      const dx = (hgt[y * size + xr] - hgt[y * size + xl]) * s;
      const dy = (hgt[yd * size + x] - hgt[yu * size + x]) * s;
      let nx = -dx, ny = dy, nz = 1; // OpenGL convention (+Y up in texture space)
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const k = (y * size + x) * 4;
      nor[k] = (nx * 0.5 + 0.5) * 255; nor[k + 1] = (ny * 0.5 + 0.5) * 255; nor[k + 2] = (nz * 0.5 + 0.5) * 255; nor[k + 3] = 255;
    }
  }
  return { col, rough, nor, size };
}

function toTex(data, size, srgb, aniso) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso;
  t.flipY = false;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// ---------- generators (one tile = metres noted) ----------
const GEN = {
  // old varnished wooden strip floor (Korean school corridor "maru"), tile 2m
  wood(u, v, o) {
    const cols = 16, col = Math.floor(u * cols), uu = u * cols - col;
    const off = hash(col, 3, 9);
    const vv = v * 2 + off, seg = Math.floor(vv), lv = vv - seg;
    const segId = ((seg % 2) + 2) % 2;
    const tone = hash(col, segId, 4);
    const gap = (uu < 0.035 || uu > 0.965 || lv < 0.008 || lv > 0.992) ? 1 : 0;
    const grain = fbm(u, v, 256, 6, 3, 11 + col);
    const streak = Math.sin((u * cols * 6 + grain * 3.0 + tone * 10) * Math.PI) * 0.5 + 0.5;
    const big = fbm(u, v, 4, 4, 5, 2);
    const wear = sstep(0.5, 0.72, fbm(u, v, 6, 6, 4, 7));
    const dirt = sstep(0.55, 0.8, fbm(u, v, 12, 12, 4, 13)) * 0.7 + gap * 0.9;
    let r = 0.30 + tone * 0.10 + streak * 0.05 - big * 0.08;
    let g = r * 0.62, b = r * 0.40;
    r = mix(r, 0.34, wear * 0.5); g = mix(g, 0.27, wear * 0.5); b = mix(b, 0.2, wear * 0.5);
    const d = 1 - dirt * 0.65;
    o.r = r * d; o.g = g * d; o.b = b * d;
    o.h = (gap ? -1.2 : 0) + streak * 0.15 + grain * 0.3 - wear * 0.2 + (hash(col, segId, 7) - 0.5) * 0.25;
    o.ro = clamp(0.28 + wear * 0.38 + dirt * 0.35 + grain * 0.06);
  },
  // dirty off-white plaster upper wall, tile 2m
  plaster(u, v, o) {
    const n1 = fbm(u, v, 4, 4, 5, 21), n2 = fbm(u, v, 32, 32, 3, 22);
    const drip = fbm(u, v, 24, 2, 4, 23);
    const stain = sstep(0.5, 0.85, n1 * 0.6 + drip * 0.6 - v * 0.1);
    const peel = sstep(0.66, 0.70, fbm(u, v, 6, 6, 5, 24));
    const crackN = fbm(u, v, 8, 8, 5, 25);
    const crack = 1 - sstep(0.0, 0.012, Math.abs(crackN - 0.5));
    let r = 0.66 + n2 * 0.06, g = 0.64 + n2 * 0.06, b = 0.58 + n2 * 0.05;
    r = mix(r, 0.42, stain * 0.7); g = mix(g, 0.36, stain * 0.7); b = mix(b, 0.25, stain * 0.7);
    r = mix(r, 0.36, peel); g = mix(g, 0.36, peel); b = mix(b, 0.35, peel);
    const c = 1 - crack * 0.7;
    o.r = r * c; o.g = g * c; o.b = b * c;
    o.h = n2 * 0.4 - peel * 0.8 - crack * 0.9;
    o.ro = 0.9 - stain * 0.1;
  },
  // green oil-painted lower wall (wainscot), tile 2m
  paint(u, v, o) {
    const n = fbm(u, v, 8, 8, 4, 31);
    const scuff = sstep(0.62, 0.8, fbm(u, v, 3, 48, 3, 32));
    const chip = sstep(0.71, 0.74, fbm(u, v, 14, 14, 4, 33));
    const grime = sstep(0.3, 0.9, fbm(u, v, 5, 3, 4, 34)) * 0.5;
    let r = 0.15 + n * 0.04, g = 0.26 + n * 0.04, b = 0.22 + n * 0.03;
    r = mix(r, 0.55, chip); g = mix(g, 0.53, chip); b = mix(b, 0.48, chip);
    const d = 1 - grime * 0.6 - scuff * 0.25;
    o.r = r * d; o.g = g * d; o.b = b * d;
    o.h = -chip * 0.7 + n * 0.15 - scuff * 0.1;
    o.ro = clamp(0.32 + chip * 0.5 + scuff * 0.3 + grime * 0.2);
  },
  // acoustic ceiling tiles 60cm, tile 1.2m
  ceiling(u, v, o) {
    const tu = (u * 2) % 1, tv = (v * 2) % 1;
    const seam = (tu < 0.012 || tu > 0.988 || tv < 0.012 || tv > 0.988) ? 1 : 0;
    const hole = (Math.hypot(((u * 64) % 1) - 0.5, ((v * 64) % 1) - 0.5) < 0.18 && hash(Math.floor(u * 64), Math.floor(v * 64), 5) > 0.35) ? 1 : 0;
    const stain = sstep(0.55, 0.75, fbm(u, v, 3, 3, 5, 41));
    const ring = 1 - sstep(0.0, 0.02, Math.abs(fbm(u, v, 3, 3, 5, 41) - 0.62));
    let r = 0.56, g = 0.55, b = 0.51;
    r = mix(r, 0.40, stain); g = mix(g, 0.33, stain); b = mix(b, 0.22, stain);
    const d = 1 - seam * 0.5 - hole * 0.35 - ring * 0.3;
    o.r = r * d; o.g = g * d; o.b = b * d;
    o.h = -seam * 1.0 - hole * 0.5;
    o.ro = 0.95;
  },
  // painted wood door (whole door = 1 tile)
  door(u, v, o) {
    const grain = fbm(u, v, 3, 40, 4, 51);
    const scratch = 1 - sstep(0.0, 0.006, Math.abs(fbm(u, v, 20, 2, 3, 52) - 0.5));
    const grime = sstep(0.2, 1.0, (1 - v) * 0.6 + fbm(u, v, 4, 4, 4, 53) * 0.6);
    const chip = sstep(0.7, 0.73, fbm(u, v, 10, 10, 4, 54));
    const panel = (Math.abs(u - 0.5) < 0.38 && v > 0.08 && v < 0.5) ? 1 : 0;
    const edge = panel ? 0 : ((Math.abs(Math.abs(u - 0.5) - 0.38) < 0.01 && v > 0.08 && v < 0.5) || (Math.abs(v - 0.08) < 0.008 || Math.abs(v - 0.5) < 0.008) && Math.abs(u - 0.5) < 0.38) ? 1 : 0;
    let r = 0.47, g = 0.40, b = 0.30;
    r = mix(r, 0.28, chip); g = mix(g, 0.18, chip); b = mix(b, 0.1, chip);
    const d = (1 - grime * 0.5) * (1 - scratch * 0.3) * (0.9 + grain * 0.2);
    o.r = r * d; o.g = g * d; o.b = b * d;
    o.h = grain * 0.2 - chip * 0.5 - scratch * 0.4 - edge * 1.2 + panel * -0.3;
    o.ro = clamp(0.45 + chip * 0.4 + grime * 0.3);
  },
  // painted steel (lockers, frames), tile 1m
  metal(u, v, o) {
    const n = fbm(u, v, 6, 6, 4, 61);
    const rust = sstep(0.6, 0.78, fbm(u, v, 5, 5, 5, 62) + (1 - v) * 0.12);
    const scratch = 1 - sstep(0.0, 0.004, Math.abs(fbm(u, v, 30, 3, 3, 63) - 0.5));
    let r = 0.28 + n * 0.04, g = 0.33 + n * 0.04, b = 0.36 + n * 0.04;
    r = mix(r, 0.30, rust); g = mix(g, 0.15, rust); b = mix(b, 0.07, rust);
    r = mix(r, 0.6, scratch * 0.5); g = mix(g, 0.6, scratch * 0.5); b = mix(b, 0.6, scratch * 0.5);
    o.r = r; o.g = g; o.b = b;
    o.h = -rust * 0.4 + n * 0.1 - scratch * 0.3;
    o.ro = clamp(0.38 + rust * 0.5 + n * 0.1 - scratch * 0.2);
  },
  // concrete (stairs, outside), tile 2m
  concrete(u, v, o) {
    const n = fbm(u, v, 8, 8, 5, 71), f = fbm(u, v, 64, 64, 2, 72);
    const stain = sstep(0.55, 0.8, fbm(u, v, 3, 3, 4, 73));
    const g0 = 0.36 + n * 0.12 + f * 0.05 - stain * 0.15;
    o.r = g0; o.g = g0 * 0.98; o.b = g0 * 0.95;
    o.h = n * 0.6 + f * 0.4;
    o.ro = 0.88;
  },
  // cheap plywood desk tops, tile 1m
  plywood(u, v, o) {
    const grain = fbm(u, v, 2, 30, 4, 81);
    const stripe = Math.sin((v * 30 + grain * 6) * Math.PI) * 0.5 + 0.5;
    const grime = sstep(0.5, 0.9, fbm(u, v, 6, 6, 4, 82));
    const r = (0.52 + stripe * 0.06) * (1 - grime * 0.4);
    o.r = r; o.g = r * 0.76; o.b = r * 0.52;
    o.h = stripe * 0.2;
    o.ro = 0.55 + grime * 0.3;
  },
};
const NSTR = { wood: 3.2, plaster: 2.2, paint: 2.0, ceiling: 2.5, door: 2.2, metal: 1.6, concrete: 2.4, plywood: 1.0 };

function tryLoad(loader, url) {
  return new Promise((res) => loader.load(url, (t) => res(t), undefined, () => res(null)));
}

export async function makeMaterials(renderer, quality, onProgress, manifest = {}) {
  const size = quality === 'high' ? 1024 : quality === 'mid' ? 512 : 256;
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), quality === 'low' ? 2 : 8);
  const loader = new THREE.TextureLoader();
  const sets = {};
  const names = Object.keys(GEN);
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    // optional real scans
    const base = `assets/textures/${name}/`;
    const scanned = (manifest.textures || []).includes(name);
    const [c, n, r] = !scanned ? [null, null, null] : await Promise.all([tryLoad(loader, base + 'color.jpg'), tryLoad(loader, base + 'normal.jpg'), tryLoad(loader, base + 'rough.jpg')]);
    if (c && n && r) {
      for (const t of [c, n, r]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; }
      c.colorSpace = THREE.SRGBColorSpace;
      sets[name] = { map: c, normalMap: n, roughnessMap: r, scanned: true };
    } else {
      const sz = (name === 'door' || name === 'plywood' || name === 'metal') ? Math.max(256, size / 2) : size;
      const d = build(sz, GEN[name], NSTR[name]);
      sets[name] = { map: toTex(d.col, sz, true, aniso), normalMap: toTex(d.nor, sz, false, aniso), roughnessMap: toTex(d.rough, sz, false, aniso) };
    }
    onProgress && onProgress((i + 1) / names.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  const mk = (name, extra = {}) => new THREE.MeshStandardMaterial({
    map: sets[name].map, normalMap: sets[name].normalMap, roughnessMap: sets[name].roughnessMap,
    roughness: 1, metalness: 0, ...extra,
  });
  return {
    wood: mk('wood'),
    plaster: mk('plaster'),
    paint: mk('paint'),
    ceiling: mk('ceiling'),
    door: mk('door'),
    metal: mk('metal', { metalness: 0.35 }),
    concrete: mk('concrete'),
    plywood: mk('plywood'),
    sets,
  };
}

// ---------- small canvas textures ----------
export function flashlightCookie() {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  const img = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x - s / 2) / (s / 2), dy = (y - s / 2) / (s / 2);
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    let v = Math.exp(-r * r * 2.2) * 0.85;
    v += Math.exp(-Math.pow((r - 0.42) / 0.05, 2)) * 0.22;         // reflector ring
    v += Math.exp(-Math.pow((r - 0.7) / 0.08, 2)) * 0.08;
    v *= 0.9 + 0.1 * Math.sin(ang * 7 + r * 9);                      // reflector imperfection
    v += Math.exp(-r * r * 30) * 0.5;                                // hot spot
    v *= 1 - sstep(0.88, 1.0, r);
    v = clamp(v);
    const k = (y * s + x) * 4;
    img.data[k] = v * 255; img.data[k + 1] = v * 247; img.data[k + 2] = v * 230; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function nightSkyTexture() {
  const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#05070d'); grd.addColorStop(0.55, '#0d1322'); grd.addColorStop(0.75, '#161d2c'); grd.addColorStop(1, '#06070a');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  // moon haze
  const mg = g.createRadialGradient(w * 0.7, h * 0.22, 2, w * 0.7, h * 0.22, 160);
  mg.addColorStop(0, 'rgba(200,210,235,0.9)'); mg.addColorStop(0.08, 'rgba(160,175,210,0.35)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mg; g.fillRect(0, 0, w, h);
  // clouds
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(30,36,52,${0.15 + Math.random() * 0.2})`;
    g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h * 0.5, 80 + Math.random() * 160, 10 + Math.random() * 18, 0, 0, Math.PI * 2); g.fill();
  }
  // distant hills / trees silhouette
  g.fillStyle = '#020203';
  g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) {
    const y = h * 0.66 - 20 * Math.sin(x * 0.006) - 12 * Math.sin(x * 0.021 + 1) - Math.random() * 10 * (Math.sin(x * 0.05) > 0.3 ? 2.5 : 0.6);
    g.lineTo(x, y);
  }
  g.lineTo(w, h); g.fill();
  // fence posts of the schoolyard
  g.fillStyle = '#010101';
  for (let x = 0; x < w; x += 22) g.fillRect(x, h * 0.72, 2, h * 0.1);
  g.fillRect(0, h * 0.73, w, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function exitSignTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#0a8a3a'; g.fillRect(0, 0, 256, 96);
  g.fillStyle = '#e8ffe8';
  g.font = 'bold 40px sans-serif'; g.textBaseline = 'middle';
  g.fillText('비상구', 118, 50);
  // running figure pictogram (generic)
  g.strokeStyle = '#e8ffe8'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.arc(62, 22, 8, 0, 7); g.fill();
  g.beginPath(); g.moveTo(58, 34); g.lineTo(50, 58); g.lineTo(34, 78); g.moveTo(50, 58); g.lineTo(70, 68); g.lineTo(74, 86);
  g.moveTo(58, 38); g.lineTo(80, 46); g.moveTo(56, 38); g.lineTo(38, 44); g.stroke();
  g.fillRect(88, 14, 6, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function paperTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b8b2a2'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(60,50,40,0.5)';
  for (let y = 18; y < 120; y += 8) g.fillRect(14, y, 60 + Math.random() * 40, 2);
  g.fillStyle = 'rgba(80,60,30,0.25)';
  g.beginPath(); g.arc(90, 90, 30, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
