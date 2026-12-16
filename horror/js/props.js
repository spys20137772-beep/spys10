// Set dressing: real-shaped desks/chairs (instanced), decals, ceiling damage, cables,
// debris, cobwebs, moonlight shafts, and noise traps (broken glass, empty cans).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const R = (a, b) => a + Math.random() * (b - a);

// ---------- canvas decal textures ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function drips(g, w, h, color, n) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, len = h * R(0.3, 1), wd = R(2, 9);
    const grd = g.createLinearGradient(0, 0, 0, len);
    grd.addColorStop(0, color(0.55)); grd.addColorStop(0.7, color(0.25)); grd.addColorStop(1, color(0));
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(x - wd, 0);
    for (let y = 0; y <= len; y += 6) g.lineTo(x - wd * (1 - y / len * 0.7) + Math.sin(y * 0.05 + i) * 2, y);
    for (let y = len; y >= 0; y -= 6) g.lineTo(x + wd * (1 - y / len * 0.7) + Math.sin(y * 0.05 + i) * 2, y);
    g.fill();
  }
}
const TEX = {
  water: () => canvasTex(256, 512, (g, w, h) => {
    drips(g, w, h, (a) => `rgba(52,40,22,${a})`, 14);
    const rg = g.createRadialGradient(w / 2, 30, 10, w / 2, 30, 140); rg.addColorStop(0, 'rgba(60,45,25,0.5)'); rg.addColorStop(1, 'rgba(60,45,25,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, 200);
  }),
  hand: () => canvasTex(256, 256, (g) => {
    g.fillStyle = 'rgba(70,6,4,0.85)';
    const blob = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill(); g.restore(); };
    blob(128, 160, 42, 50, 0);
    [[78, 88, -0.35, 52], [108, 66, -0.12, 62], [142, 64, 0.08, 64], [172, 84, 0.3, 54]].forEach(([x, y, a, l]) => { blob(x, y, 11, l / 2, a); blob(x - Math.sin(a) * l * 0.5, y - l * 0.45, 10, 10, a); });
    blob(70, 178, 12, 30, -1.0);
    drips(g, 256, 256, (a) => `rgba(70,6,4,${a})`, 0);
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(70,6,4,0.6)'; g.fillRect(100 + i * 14, 190, R(3, 6), R(30, 66)); }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.5})`; g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
  }),
  claws: () => canvasTex(256, 256, (g) => {
    g.strokeStyle = 'rgba(20,14,10,0.9)'; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      g.lineWidth = R(3, 6); g.beginPath();
      let x = 60 + k * 36, y = 20;
      g.moveTo(x, y);
      while (y < 236) { y += R(8, 16); x += R(-4, 6); g.lineTo(x, y); }
      g.stroke();
      g.strokeStyle = 'rgba(200,190,170,0.25)'; g.lineWidth = 1.5; g.stroke(); g.strokeStyle = 'rgba(20,14,10,0.9)';
    }
  }),
  poster: (title, lines) => canvasTex(256, 360, (g, w, h) => {
    g.fillStyle = '#bdb6a2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2b2925'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(title, w / 2, 56);
    g.font = '18px sans-serif'; lines.forEach((l, i) => g.fillText(l, w / 2, 110 + i * 32));
    g.fillStyle = 'rgba(80,60,30,0.35)'; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 30, 0, 7); g.fill(); }
    // torn bottom corner
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.moveTo(w, h * 0.55); for (let x = w; x > w * 0.35; x -= 10) g.lineTo(x, h * 0.55 + (w - x) * 0.9 + R(-8, 8)); g.lineTo(w * 0.35, h); g.lineTo(w, h); g.fill();
  }),
  drag: () => canvasTex(128, 1024, (g, w, h) => {
    for (let i = 0; i < 9; i++) {
      const x = w / 2 + R(-26, 26);
      g.strokeStyle = `rgba(55,4,3,${R(0.25, 0.7)})`; g.lineWidth = R(2, 10);
      g.beginPath(); g.moveTo(x, 0); for (let y = 0; y < h; y += 20) g.lineTo(x + Math.sin(y * 0.01 + i) * 8, y); g.stroke();
    }
    g.globalCompositeOperation = 'destination-out';
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }),
  puddle: () => canvasTex(256, 256, (g) => {
    for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(48,4,3,${R(0.3, 0.7)})`; g.beginPath(); g.ellipse(128 + R(-40, 40), 128 + R(-40, 40), R(20, 70), R(16, 50), R(0, 3), 0, 7); g.fill(); }
  }),
  web: () => canvasTex(256, 256, (g) => {
    g.strokeStyle = 'rgba(220,220,215,0.35)'; g.lineWidth = 1;
    for (let a = 0; a < 9; a++) { const t = a / 8 * Math.PI / 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(t) * 256, Math.sin(t) * 256); g.stroke(); }
    for (let r = 20; r < 250; r += R(14, 24)) { g.beginPath(); for (let a = 0; a <= 8; a++) { const t = a / 8 * Math.PI / 2; const rr = r * (0.9 + Math.random() * 0.15); a ? g.lineTo(Math.cos(t) * rr, Math.sin(t) * rr) : g.moveTo(Math.cos(t) * rr, Math.sin(t) * rr); } g.stroke(); }
  }),
  tally: () => canvasTex(256, 128, (g) => {
    g.strokeStyle = 'rgba(30,26,22,0.85)'; g.lineWidth = 3;
    for (let k = 0; k < 4; k++) { const x0 = 16 + k * 60; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x0 + i * 10, 30 + R(-3, 3)); g.lineTo(x0 + i * 10 + R(-2, 2), 96); g.stroke(); } g.beginPath(); g.moveTo(x0 - 6, 80); g.lineTo(x0 + 40, 44); g.stroke(); }
  }),
};

function decal(group, tex, w, h, pos, rotY, rotX = 0, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: opts.rough ?? 0.6, polygonOffset: true, polygonOffsetFactor: -2, ...opts.mat });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.position.copy(pos); mesh.rotation.set(rotX, rotY, opts.rotZ || 0, 'YXZ');
  mesh.receiveShadow = true; mesh.renderOrder = 1;
  group.add(mesh);
  return mesh;
}

// ---------- desk & chair models ----------
function deskGeos() {
  const wood = [], metal = [];
  const box = (arr, w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); arr.push(g); };
  const tube = (arr, x0, y0, z0, x1, y1, z1, r = 0.011) => {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), L = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r, r, L, 8); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    g.translate(a.x, a.y, a.z); arr.push(g);
  };
  // desk: 60x42 top at 0.72, metal tube frame, book tray
  box(wood, 0.6, 0.022, 0.42, 0, 0.731, 0);
  for (const sx of [-1, 1]) {
    tube(metal, sx * 0.27, 0, 0.18, sx * 0.27, 0.72, 0.18); tube(metal, sx * 0.27, 0, -0.18, sx * 0.27, 0.72, -0.18);
    tube(metal, sx * 0.27, 0.12, 0.18, sx * 0.27, 0.12, -0.18, 0.008);
    box(metal, 0.022, 0.025, 0.42, sx * 0.29, 0.71, 0);
  }
  box(metal, 0.52, 0.006, 0.34, 0, 0.6, -0.01);        // tray bottom
  box(metal, 0.52, 0.1, 0.006, 0, 0.65, -0.18);        // tray back
  const desk = { wood: mergeGeometries(wood), metal: mergeGeometries(metal) };
  const cw = [], cm = [];
  box(cw, 0.38, 0.018, 0.36, 0, 0.44, 0);
  const back = new THREE.BoxGeometry(0.38, 0.22, 0.014); back.rotateX(-0.12); back.translate(0, 0.72, -0.19); cw.push(back);
  for (const sx of [-1, 1]) {
    tube(cm, sx * 0.17, 0, 0.16, sx * 0.17, 0.43, 0.16); tube(cm, sx * 0.17, 0, -0.16, sx * 0.17, 0.43, -0.16);
    tube(cm, sx * 0.17, 0.43, -0.16, sx * 0.17, 0.83, -0.2);
    tube(cm, sx * 0.17, 0.1, 0.16, sx * 0.17, 0.1, -0.16, 0.008);
  }
  const chair = { wood: mergeGeometries(cw), metal: mergeGeometries(cm) };
  return { desk, chair };
}

function instanced(group, geo, mat, mats) {
  const im = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  im.castShadow = true; im.receiveShadow = true;
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();
  group.add(im);
  return im;
}
const M4 = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

export function buildProps(scene, level, M, quality) {
  const group = new THREE.Group(); scene.add(group);
  const { CW, CH, Z_IN, Z_END } = level;
  const RX = -9.0;
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2b2d2f, roughness: 0.45, metalness: 0.7 });
  const colliders = level.staticColliders;

  // ---------- desks and chairs ----------
  const { desk, chair } = deskGeos();
  const dM = [], cM = [];
  for (const r of level.rooms) {
    for (let cx = 0; cx < 4; cx++) for (let cz = 0; cz < 4; cz++) {
      const x = -3.1 - cx * 1.45 + R(-0.08, 0.08), z = r.z0 - 3.0 - cz * 1.3 + R(-0.08, 0.08);
      const ry = Math.PI + R(-0.12, 0.12);
      if (Math.random() < 0.15) { dM.push(M4(x, 0.3, z, Math.PI / 2 - 0.2, ry, R(-0.3, 0.3))); continue; }
      dM.push(M4(x, 0, z, 0, ry, 0));
      colliders.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.22, z1: z + 0.22 });
      if (Math.random() < 0.12) cM.push(M4(x + R(-0.3, 0.3), 0.19, z - 0.5, R(1.2, 1.6), R(0, 6), 0));
      else cM.push(M4(x + R(-0.08, 0.08), 0, z - 0.42 + R(-0.05, 0.12), 0, ry + R(-0.3, 0.3), 0));
    }
  }
  // corridor: a few knocked-over chairs and a desk left in the hall
  for (const [x, z, rx] of [[0.6, -12.5, 1.45], [-0.9, -26.8, -1.5], [0.4, -38.2, 1.6]]) cM.push(M4(x, 0.2, z, rx, R(0, 6), 0));
  dM.push(M4(0.95, 0, -31.8, 0, 0.5, 0)); colliders.push({ x0: 0.62, x1: 1.28, z0: -32.1, z1: -31.5 });
  instanced(group, desk.wood, M.plywood, dM); instanced(group, desk.metal, darkMetal, dM);
  instanced(group, chair.wood, M.plywood, cM); instanced(group, chair.metal, darkMetal, cM);

  // ---------- decals ----------
  const T = {};
  for (const k of ['water', 'hand', 'claws', 'drag', 'puddle', 'web', 'tally']) T[k] = TEX[k]();
  const wallL = -CW + 0.004, wallR = CW - 0.004;
  for (let i = 0; i < 9; i++) {
    const left = Math.random() < 0.5, hgt = R(1.4, 2.2);
    decal(group, T.water, R(0.8, 1.6), hgt, new THREE.Vector3(left ? wallL : wallR, CH - hgt / 2, R(Z_END + 2, Z_IN - 2)), left ? Math.PI / 2 : -Math.PI / 2);
  }
  // bloody handprints near doors and one on a window
  level.doors.forEach((d, i) => { if (i % 3 === 1) decal(group, T.hand, 0.2, 0.2, new THREE.Vector3(wallL, R(1.0, 1.5), d.z + 0.62), Math.PI / 2, 0, { rotZ: R(-0.5, 0.5) }); });
  decal(group, T.hand, 0.2, 0.2, new THREE.Vector3(CW + 0.05, 1.4, -23.3), -Math.PI / 2, 0, { rotZ: 0.4 });
  decal(group, T.claws, 0.5, 0.6, new THREE.Vector3(wallL, 1.25, -33.4), Math.PI / 2);
  decal(group, T.claws, 0.4, 0.5, new THREE.Vector3(wallR, 0.6, -19.4), -Math.PI / 2);
  decal(group, T.tally, 0.5, 0.25, new THREE.Vector3(wallL, 0.5, -41.0), Math.PI / 2);
  // posters on notice boards
  const posters = [['복도 통행 안내', ['복도에서 뛰지 맙시다', '우측 통행', '실내화 착용']], ['가정통신문', ['야간 출입 금지', '건물 안전 점검', '보호자 확인 후 제출']], ['급식 안내', ['12월 식단표', '', '']], ['분실물', ['주인을 찾습니다', '교무실 문의', '']]];
  level.rooms.forEach((r, i) => { const [t, l] = posters[i % posters.length]; decal(group, TEX.poster(t, l), 0.42, 0.59, new THREE.Vector3(-CW + 0.056, 1.6, r.z0 - 4.1 + R(-0.4, 0.4)), Math.PI / 2, 0, { rotZ: R(-0.06, 0.06) }); });
  // a long blood drag from the stairwell barricade into the last classroom door
  const dragPts = [[0.6, -45.2], [0.1, -42.0], [-0.5, -38.5], [-1.3, -35.3]];
  for (let i = 0; i < dragPts.length - 1; i++) {
    const [x0, z0] = dragPts[i], [x1, z1] = dragPts[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    decal(group, T.drag, 0.32, len, new THREE.Vector3((x0 + x1) / 2, 0.004 + i * 0.0005, (z0 + z1) / 2), Math.atan2(x1 - x0, z1 - z0), -Math.PI / 2, { rough: 0.25 });
  }
  decal(group, T.puddle, 1.0, 1.0, new THREE.Vector3(0.55, 0.005, -45.3), 0, -Math.PI / 2, { rough: 0.15 });
  decal(group, T.puddle, 0.5, 0.5, new THREE.Vector3(-0.7, 0.005, -14.2), 1, -Math.PI / 2, { rough: 0.15 });
  // cobwebs in upper corners
  for (let i = 0; i < 10; i++) {
    const left = Math.random() < 0.5, z = R(Z_END + 1, Z_IN - 1);
    const w = decal(group, T.web, 0.7, 0.7, new THREE.Vector3(left ? -CW + 0.25 : CW - 0.25, CH - 0.25, z), 0, 0, { mat: { side: THREE.DoubleSide } });
    w.lookAt(w.position.x + (left ? 1 : -1), w.position.y - 1, w.position.z);
    w.rotateZ(left ? Math.PI * 0.75 : -Math.PI * 0.75);
  }

  // ---------- ceiling damage: missing tiles, hanging tiles, cables ----------
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x010101 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.6 });
  const hanging = [];
  for (let i = 0; i < 7; i++) {
    const x = R(-1.0, 1.0), z = R(Z_END + 3, Z_IN - 3);
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), holeMat);
    hole.rotation.x = Math.PI / 2; hole.position.set(Math.round(x / 0.6) * 0.6, CH - 0.002, Math.round(z / 0.6) * 0.6);
    group.add(hole);
    if (i % 2 === 0) {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.015, 0.6), M.ceiling);
      tile.position.set(hole.position.x + 0.28, CH - 0.32, hole.position.z); tile.rotation.z = 1.1 + R(-0.2, 0.2);
      tile.castShadow = true; group.add(tile); hanging.push(tile);
    }
    // dangling cable
    const a = hole.position.clone(), drop = R(0.6, 1.3);
    const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector3(a.x + Math.sin(t * 3) * 0.08, CH - t * drop, a.z + t * 0.2)); }
    const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.008, 5), cableMat);
    cable.castShadow = true; group.add(cable); hanging.push(cable);
  }

  // ---------- debris (plaster chunks along the walls) ----------
  const chunkGeo = new THREE.DodecahedronGeometry(0.04, 0);
  const cMats = [];
  for (let i = 0; i < 120; i++) {
    const left = Math.random() < 0.5; const s = R(0.3, 1.6);
    cMats.push(new THREE.Matrix4().compose(new THREE.Vector3(left ? -CW + R(0.05, 0.3) : CW - R(0.05, 0.3), 0.02 * s, R(Z_END + 0.5, Z_IN - 0.5)), new THREE.Quaternion().setFromEuler(new THREE.Euler(R(0, 6), R(0, 6), R(0, 6))), new THREE.Vector3(s, s * 0.6, s)));
  }
  instanced(group, chunkGeo, M.plaster, cMats);

  // ---------- noise traps ----------
  const traps = [];
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xa8b4b8, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const shardSpots = [];
  level.bays.forEach((bz, i) => { if (level.broken.has(i)) shardSpots.push(new THREE.Vector3(CW - 0.45, 0, bz + 0.4)); });
  while (shardSpots.length < 4) shardSpots.push(new THREE.Vector3(R(-0.9, 0.9), 0, R(Z_END + 4, -4)));
  for (const c of shardSpots) {
    const geos = [];
    for (let k = 0; k < 26; k++) {
      const g = new THREE.BufferGeometry();
      const s = R(0.02, 0.09), a = R(0, 6.28);
      const v = [0, 0, 0, Math.cos(a) * s, 0, Math.sin(a) * s, Math.cos(a + R(0.4, 1.4)) * s * R(0.5, 1), 0, Math.sin(a + R(0.4, 1.4)) * s * R(0.5, 1)];
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      g.rotateX(R(-0.15, 0.15)); g.rotateZ(R(-0.15, 0.15));
      const rr = Math.sqrt(Math.random()) * 0.5, aa = R(0, 6.28);
      g.translate(c.x + Math.cos(aa) * rr, 0.004, c.z + Math.sin(aa) * rr * 1.4);
      geos.push(g);
    }
    const mesh = new THREE.Mesh(mergeGeometries(geos), glassMat);
    mesh.receiveShadow = true; group.add(mesh);
    traps.push({ kind: 'glass', pos: c, r: 0.55, cool: 0 });
  }
  const canGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.12, 14, 3, false);
  { const p = canGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs(y) < 0.05) { p.setX(i, p.getX(i) * R(0.85, 1.02)); p.setZ(i, p.getZ(i) * R(0.85, 1.02)); } } canGeo.computeVertexNormals(); }
  const canMat = new THREE.MeshStandardMaterial({ map: M.sets.metal.map, color: 0x8a6a48, roughness: 0.35, metalness: 0.8 });
  for (let i = 0; i < 5; i++) {
    const can = new THREE.Mesh(canGeo, canMat);
    can.position.set(R(-1.2, 1.2), 0.033, R(Z_END + 3, -3)); can.rotation.set(Math.PI / 2, 0, R(0, 6));
    can.castShadow = true; group.add(can);
    traps.push({ kind: 'can', obj: can, pos: can.position, r: 0.35, vel: new THREE.Vector3(), cool: 0 });
  }

  // ---------- things you can pick up and throw to lure it away ----------
  const throwables = [];
  const chalkMat = new THREE.MeshStandardMaterial({ color: 0xd8d2bf, roughness: 0.85 });
  const bottleGeo = new THREE.LatheGeometry([[0, 0], [0.032, 0], [0.034, 0.01], [0.034, 0.16], [0.028, 0.19], [0.013, 0.22], [0.012, 0.27], [0.014, 0.275], [0, 0.275]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const bottleMat = new THREE.MeshStandardMaterial({ color: 0x1d3a22, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.75 });
  const spots = [[CW - 0.06, 0.99, -5.5], [-1.2, 0, -18.6], [CW - 0.06, 0.99, -26.8], [0.9, 0, -40.0], [-1.25, 0, -9.0]];
  spots.forEach(([x, y, z], i) => {
    const kind = i % 2 ? 'bottle' : 'chalk';
    const obj = kind === 'chalk' ? new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.06), chalkMat) : new THREE.Mesh(bottleGeo, bottleMat);
    obj.position.set(x, y + (kind === 'chalk' ? 0.025 : 0), z); obj.rotation.y = R(0, 6);
    if (kind === 'bottle' && Math.random() < 0.5) { obj.rotation.z = Math.PI / 2; obj.position.y = y + 0.034; }
    obj.castShadow = true; group.add(obj);
    throwables.push({ kind, obj, pos: obj.position, label: kind === 'chalk' ? '분필 상자 줍기' : '빈 병 줍기' });
  });

  // ---------- moonlight shafts through the windows ----------
  const md = new THREE.Vector3(-22, -16, -6).normalize();
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uI: { value: 1 } },
    vertexShader: `attribute float aAlong; attribute vec2 aEdge; varying float vA; varying vec2 vE; varying vec3 vW;
      void main(){ vA = aAlong; vE = aEdge; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; uniform float uI; varying float vA; varying vec2 vE; varying vec3 vW;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){
        float edge = smoothstep(0.0, 0.35, vE.x) * smoothstep(0.0, 0.35, 1.0 - vE.x) * smoothstep(0.0, 0.25, vE.y) * smoothstep(0.0, 0.25, 1.0 - vE.y);
        float fall = (1.0 - vA) * smoothstep(0.0, 0.08, vA);
        float nz = 0.55 + 0.45 * n3(vW * 2.2 + vec3(0.0, uT * 0.05, uT * 0.03));
        float a = edge * fall * nz * 0.035 * uI;
        gl_FragColor = vec4(vec3(0.55, 0.65, 0.9) * a, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  const sgeos = [];
  const L = 3.8, slices = 9;
  level.bays.forEach((bz) => {
    // slices across the corridor axis: from inside the corridor they face the camera and read as a soft volume
    for (let k = 0; k < slices; k++) {
      const u = (k + 0.5) / slices, z = bz - 1.15 + u * 2.3;
      const y0 = 0.97, y1 = 2.53;
      const P = [[CW + 0.05, y0, 0], [CW + 0.05, y1, 0], [CW + 0.05 + md.x * L, y1 + md.y * L, 1], [CW + 0.05 + md.x * L, y0 + md.y * L, 1]];
      const pos = [], along = [], edge = [];
      for (const [x, y, t] of P) { pos.push(x, y, z + md.z * L * t); along.push(t); edge.push(u, (y - md.y * L * t - y0) / (y1 - y0)); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
      g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      sgeos.push(g);
    }
  });
  // slices are flat; give them an interior gradient by also adding long side planes
  const shafts = new THREE.Mesh(mergeGeometries(sgeos), shaftMat);
  shafts.frustumCulled = false; shafts.renderOrder = 4;
  if (quality !== 'low') group.add(shafts);

  return { group, traps, throwables, shafts, shaftMat, hanging, moonDir: md };
}
