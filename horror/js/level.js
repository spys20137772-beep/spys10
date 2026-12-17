// Corridor of the abandoned school (stage 1 test build).
// All static geometry is merged per material -> few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nightSkyTexture, exitSignTexture, paperTexture } from './textures.js?v=1797497594';

const CW = 1.6;          // half corridor width
const CH = 3.0;          // ceiling height
const Z_IN = 2.0;        // entrance wall
const Z_END = -46.0;     // end wall

function signTexture(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#c9c2ae'; g.fillRect(0, 0, 256, 96);
  g.fillStyle = 'rgba(70,55,30,0.35)';
  for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(Math.random() * 256, Math.random() * 96, Math.random() * 14, 0, 7); g.fill(); }
  g.fillStyle = '#1b1a18'; g.font = 'bold 46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 50);
  g.strokeStyle = '#3b3326'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 90);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

class Builder {
  constructor() { this.parts = new Map(); this.colliders = []; this.blockers = []; }
  box(mat, cx, cy, cz, w, h, d, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Matrix4();
    if (o.rot) m.makeRotationFromEuler(new THREE.Euler(o.rot[0], o.rot[1], o.rot[2]));
    m.setPosition(cx, cy, cz);
    g.applyMatrix4(m);
    if (!o.localUV) {
      const tile = o.tile || 2;
      const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        let u, v;
        if (nx >= ny && nx >= nz) { u = z; v = y; } else if (ny >= nz) { u = x; v = z; } else { u = x; v = y; }
        uv.setXY(i, u / tile, v / tile);
      }
    }
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    if (o.collide) this.colliders.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
    if (o.block) this.blockers.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
    return g;
  }
  build(group, opts = {}) {
    for (const [mat, list] of this.parts) {
      const geo = mergeGeometries(list, false);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mat.userData.noShadow ? false : true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  }
}

export function buildLevel(scene, M, quality) {
  const group = new THREE.Group();
  scene.add(group);
  const B = new Builder();

  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.5, metalness: 0.6 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8d9094, roughness: 0.35, metalness: 0.8 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 0.85 });
  const corkMat = new THREE.MeshStandardMaterial({ color: 0x5a4229, roughness: 0.95 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.6 });

  // ---------------- corridor shell ----------------
  const len = Z_IN - Z_END, zc = (Z_IN + Z_END) / 2;
  B.box(M.wood, 0, -0.1, zc, CW * 2, 0.2, len);
  B.box(M.ceiling, 0, CH + 0.05, zc, CW * 2, 0.1, len, { tile: 1.2 });
  // end & entrance
  B.box(M.plaster, -0.7, CH / 2, Z_END - 0.1, 1.8 + 0.4, CH, 0.2, { collide: true, block: true });
  B.box(M.plaster, 1.2, 2.6, Z_END - 0.1, 0.8, 0.8, 0.2);

  // classroom-side wall (x = -CW) with door openings
  const rooms = [];
  const hidePlaces = [];
  const roomNames = ['1-1', '1-2', '1-3', '1-4'];
  const doors = [];
  for (let i = 0; i < 4; i++) {
    const z0 = -0.5 - 9 * i;
    rooms.push({ z0, z1: z0 - 9, name: roomNames[i] });
  }
  const openings = [];
  rooms.forEach((r) => { openings.push(r.z0 - 1.3, r.z0 - 7.7); });
  // build wall segments between openings
  const segs = [];
  let cur = Z_IN;
  const sorted = openings.slice().sort((a, b) => b - a);
  for (const oz of sorted) { segs.push([cur, oz + 0.5]); cur = oz - 0.5; }
  segs.push([cur, Z_END]);
  const wx = -CW - 0.1;
  for (const [a, b] of segs) {
    const l = a - b, c = (a + b) / 2;
    B.box(M.paint, wx, 0.55, c, 0.2, 1.1, l, { collide: true, block: true });
    B.box(M.plaster, wx, 1.1 + (CH - 1.1) / 2, c, 0.2, CH - 1.1, l);
  }
  for (const oz of sorted) {
    B.box(M.plaster, wx, 2.15 + (CH - 2.15) / 2, oz, 0.2, CH - 2.15, 1.0);
    // door frame
    B.box(darkMetal, -CW + 0.02, 1.075, oz + 0.53, 0.06, 2.15, 0.06);
    B.box(darkMetal, -CW + 0.02, 1.075, oz - 0.53, 0.06, 2.15, 0.06);
    B.box(darkMetal, -CW + 0.02, 2.17, oz, 0.06, 0.06, 1.12);
  }

  // window side wall (x = +CW)
  const wx2 = CW + 0.1;
  const glassGeo = [];
  B.box(M.paint, wx2, 0.475, zc, 0.2, 0.95, len, { collide: true, block: true });
  B.box(M.plaster, wx2, 2.775, zc, 0.2, 0.45, len);
  const bays = [];
  for (let z = Z_IN - 1.6; z > Z_END + 1.2; z -= 3.0) bays.push(z);
  // piers
  let pz = Z_IN;
  for (const bz of bays) {
    const a = pz, b = bz + 1.2;
    if (a - b > 0.01) B.box(M.plaster, wx2, 1.75, (a + b) / 2, 0.2, 1.6, a - b, { block: true });
    pz = bz - 1.2;
  }
  B.box(M.plaster, wx2, 1.75, (pz + Z_END) / 2, 0.2, 1.6, pz - Z_END, { block: true });
  const broken = new Set();
  bays.forEach((bz, i) => {
    // frames
    B.box(frameMat, CW + 0.05, 0.97, bz, 0.12, 0.04, 2.4);
    B.box(frameMat, CW + 0.05, 2.53, bz, 0.12, 0.04, 2.4);
    B.box(frameMat, CW + 0.05, 1.75, bz + 1.18, 0.12, 1.6, 0.04);
    B.box(frameMat, CW + 0.05, 1.75, bz - 1.18, 0.12, 1.6, 0.04);
    B.box(frameMat, CW + 0.05, 1.75, bz, 0.12, 1.6, 0.05);
    B.box(frameMat, CW + 0.05, 2.15, bz, 0.12, 0.035, 2.4);
    // sill
    B.box(M.paint, CW - 0.04, 0.96, bz, 0.12, 0.04, 2.5, { tile: 1 });
    if (Math.random() < 0.18) broken.add(i);
    for (const side of [-0.59, 0.59]) {
      if (broken.has(i) && side > 0) continue;
      const g = new THREE.PlaneGeometry(1.12, 1.56);
      g.rotateY(-Math.PI / 2); g.translate(CW + 0.06, 1.75, bz + side);
      glassGeo.push(g);
    }
  });
  bays.forEach((bz) => B.colliders.push({ x0: CW, x1: CW + 0.3, z0: bz - 1.25, z1: bz + 1.25 }));

  // wainscot rail + baseboards
  B.box(baseMat, -CW + 0.015, 1.1, zc, 0.03, 0.05, len, { tile: 1 });
  B.box(baseMat, -CW + 0.01, 0.06, zc, 0.02, 0.12, len, { tile: 1 });
  B.box(baseMat, CW - 0.01, 0.06, zc, 0.02, 0.12, len, { tile: 1 });

  // ---------------- entrance (locked glass doors) ----------------
  B.box(M.plaster, -1.15, CH / 2, Z_IN + 0.1, 0.9, CH, 0.2, { collide: true, block: true });
  B.box(M.plaster, 1.15, CH / 2, Z_IN + 0.1, 0.9, CH, 0.2, { collide: true, block: true });
  B.box(M.plaster, 0, 2.6, Z_IN + 0.1, 1.4, 0.8, 0.2);
  B.box(frameMat, 0, 2.18, Z_IN + 0.1, 1.4, 0.05, 0.08);
  for (const x of [-0.69, 0.69]) B.box(frameMat, x, 1.1, Z_IN + 0.1, 0.04, 2.2, 0.08);
  const gateCollider = { x0: -0.7, x1: 0.7, z0: Z_IN, z1: Z_IN + 0.2 };
  B.colliders.push(gateCollider);
  // two glass door leaves on hinges (they swing open once the padlock is off)
  const gateGlassMat = new THREE.MeshStandardMaterial({ color: 0x0e1215, roughness: 0.06, transparent: true, opacity: 0.25, depthWrite: false });
  const leaves = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.position.set(side * 0.67, 0, Z_IN + 0.1);
    const leaf = new THREE.Group(); leaf.position.x = -side * 0.335;
    const fr = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), frameMat); m.position.set(x, y, 0); m.castShadow = true; leaf.add(m); };
    fr(0.67, 0.05, 0, 0.03); fr(0.67, 0.05, 0, 2.14); fr(0.67, 0.05, 0, 1.1); fr(0.04, 2.15, -0.315, 1.08); fr(0.04, 2.15, 0.315, 1.08);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 2.05), gateGlassMat); gl.position.set(0, 1.08, 0); gl.renderOrder = 2; leaf.add(gl);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.06), darkMetal); handle.position.set(side * 0.3, 1.05, -0.04); leaf.add(handle);
    hinge.add(leaf); group.add(hinge); leaves.push({ hinge, side });
  }
  // chain + three padlocks through the handles
  const chain = new THREE.Group();
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.45, metalness: 0.8 });
  for (let k = 0; k < 9; k++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 10), chainMat); l.position.set(-0.08 + k * 0.02, 1.05 + Math.sin(k * 0.8) * 0.01, Z_IN - 0.04); l.rotation.y = k % 2 ? Math.PI / 2 : 0; chain.add(l); }
  const padlocks = [];
  for (let k = 0; k < 3; k++) {
    const p = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 0.02), new THREE.MeshStandardMaterial({ color: 0x8a6a2a, roughness: 0.35, metalness: 0.85 }));
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 12, Math.PI), chainMat); shackle.position.y = 0.027;
    p.add(body, shackle); p.position.set(-0.06 + k * 0.06, 0.99 - (k % 2) * 0.03, Z_IN - 0.05); p.rotation.z = (k - 1) * 0.15;
    chain.add(p); padlocks.push(p);
  }
  group.add(chain);
  // shoe cabinet near entrance
  for (let k = 0; k < 3; k++) {
    B.box(M.metal, -CW + 0.2, 0.75, 1.5 - k * 0.52, 0.36, 1.5, 0.5, { collide: true, tile: 1 });
  }
  // exit sign
  const exit = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), new THREE.MeshBasicMaterial({ map: exitSignTexture(), toneMapped: false, color: 0x6f8f74 }));
  exit.position.set(0, 2.62, Z_IN - 0.01); exit.rotation.y = Math.PI;
  group.add(exit);
  const exitLight = new THREE.PointLight(0x2bff6a, 0.35, 4.5, 2);
  exitLight.position.set(0, 2.45, Z_IN - 0.3);
  group.add(exitLight);

  // ---------------- stairwell at the end (barricaded) ----------------
  B.box(M.concrete, 0.8, -0.1, Z_END - 2.2, 1.6, 0.2, 4.2);
  B.box(M.plaster, 1.7, CH / 2, Z_END - 2.2, 0.2, CH, 4.4, { block: true });
  B.box(M.plaster, -0.1, CH / 2, Z_END - 2.2, 0.2, CH, 4.4, { block: true });
  B.box(M.plaster, 0.8, CH / 2, Z_END - 4.4, 2.0, CH, 0.2, { block: true });
  for (let s = 0; s < 10; s++) B.box(M.concrete, 0.8, 0.09 + s * 0.17, Z_END - 1.0 - s * 0.3, 1.6, 0.18 + s * 0.34, 0.3, { tile: 1 });
  B.box(M.ceiling, 0.8, CH + 0.05, Z_END - 2.2, 1.8, 0.1, 4.4, { tile: 1.2 });
  B.colliders.push({ x0: 0.0, x1: CW, z0: Z_END - 0.6, z1: Z_END + 0.2 });
  // barricade of desks
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let k = 0; k < 7; k++) {
    const y = 0.38 + Math.floor(k / 3) * 0.7, x = 0.35 + (k % 3) * 0.45;
    B.box(M.plywood, x, y + 0.36, Z_END - 0.25 + rnd(-0.1, 0.1), 0.6, 0.03, 0.42, { rot: [rnd(-0.6, 0.6), rnd(-0.5, 0.5), rnd(-0.4, 0.4)], tile: 1 });
    B.box(darkMetal, x, y, Z_END - 0.25, 0.5, 0.7, 0.04, { rot: [rnd(-0.6, 0.6), rnd(-0.5, 0.5), rnd(-0.5, 0.5)] });
  }

  // ---------------- classrooms (dark, visible through doors) ----------------
  const RX = -9.0;
  for (const r of rooms) {
    const rz = (r.z0 + r.z1) / 2;
    B.box(M.wood, (RX - CW - 0.2) / 2, -0.1, rz, -CW - 0.2 - RX, 0.2, 9);
    B.box(M.ceiling, (RX - CW - 0.2) / 2, CH + 0.05, rz, -CW - 0.2 - RX, 0.1, 9, { tile: 1.2 });
    B.box(M.plaster, RX - 0.1, CH / 2, rz, 0.2, CH, 9, { collide: true, block: true });
    B.box(M.plaster, (RX - CW) / 2, CH / 2, r.z0 + 0.1, -CW - RX + 0.2, CH, 0.2, { collide: true, block: true });
    // blackboard on the front wall
    B.box(boardMat, (RX - CW) / 2, 1.6, r.z0 - 0.02, 4.2, 1.2, 0.04, { tile: 1 });
    B.box(M.plywood, (RX - CW) / 2, 0.98, r.z0 - 0.07, 4.3, 0.04, 0.12, { tile: 1 });
    // teacher's desk: open knee space facing the blackboard (you can hide under it)
    const tx = (RX - CW) / 2, tz = r.z0 - 1.6;
    B.box(M.plywood, tx, 0.76, tz, 1.4, 0.04, 0.72, { tile: 1, collide: true });
    B.box(M.metal, tx - 0.66, 0.37, tz, 0.04, 0.74, 0.66, { tile: 1 });
    B.box(M.metal, tx + 0.66, 0.37, tz, 0.04, 0.74, 0.66, { tile: 1 });
    B.box(M.metal, tx, 0.42, tz - 0.32, 1.3, 0.64, 0.03, { tile: 1 });
    hidePlaces.push({ kind: 'desk', label: '교탁 밑에 숨기', enter: new THREE.Vector3(tx, 0, tz + 0.7), cam: new THREE.Vector3(tx + 0.05, 0.5, tz - 0.05), yaw: Math.PI, room: r.name });
  }
  B.box(M.plaster, (RX - CW) / 2, CH / 2, rooms[3].z1 - 0.1, -CW - RX + 0.2, CH, 0.2, { collide: true, block: true });

  // ---------------- lockers along the end section ----------------
  const lockerZ = [];
  for (let z = -37.2; z > Z_END + 0.6; z -= 0.42) lockerZ.push(z);
  const openable = new Set([3, 9, 15]);
  const lockerDoors = [];
  lockerZ.forEach((z, i) => {
    if (!openable.has(i)) {
      B.box(M.metal, -CW + 0.22, 0.9, z, 0.4, 1.8, 0.4, { tile: 1 });
      B.box(darkMetal, -CW + 0.43, 1.45, z, 0.01, 0.12, 0.25);
      return;
    }
    // hollow locker: back, sides, top, bottom; door is a separate hinged mesh
    B.box(M.metal, -CW + 0.03, 0.9, z, 0.02, 1.8, 0.4, { tile: 1 });
    B.box(M.metal, -CW + 0.22, 0.9, z - 0.195, 0.4, 1.8, 0.01, { tile: 1 });
    B.box(M.metal, -CW + 0.22, 0.9, z + 0.195, 0.4, 1.8, 0.01, { tile: 1 });
    B.box(M.metal, -CW + 0.22, 1.795, z, 0.4, 0.01, 0.4, { tile: 1 });
    B.box(M.metal, -CW + 0.22, 0.005, z, 0.4, 0.01, 0.4, { tile: 1 });
    const pivot = new THREE.Group(); pivot.position.set(-CW + 0.425, 0, z + 0.19);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.012, 1.78, 0.38), M.metal);
    door.position.set(0, 0.9, -0.19); door.castShadow = door.receiveShadow = true;
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.16, 0.26), blackMat); vent.position.set(0, 1.55, -0.19);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.02), darkMetal); handle.position.set(0.01, 1.05, -0.34);
    pivot.add(door, vent, handle); group.add(pivot);
    const place = { kind: 'locker', label: '사물함에 숨기', enter: new THREE.Vector3(-CW + 0.95, 0, z), cam: new THREE.Vector3(-CW + 0.2, 1.55, z), yaw: -Math.PI / 2, pivot, open: 0, target: 0 };
    hidePlaces.push(place); lockerDoors.push(place);
  });
  B.colliders.push({ x0: -CW, x1: -CW + 0.45, z0: Z_END, z1: -37.0 });

  // ---------------- notice boards & class signs ----------------
  const signMats = [];
  rooms.forEach((r, i) => {
    B.box(corkMat, -CW + 0.03, 1.55, r.z0 - 4.5, 0.04, 1.0, 2.2, { tile: 1 });
    const sm = new THREE.MeshStandardMaterial({ map: signTexture(r.name), roughness: 0.8 });
    signMats.push(sm);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.48), sm);
    sign.position.set(-CW + 0.26, 2.42, r.z0 - 1.3);
    sign.rotation.y = Math.PI / 2;
    sign.rotation.z = i === 2 ? 0.35 : 0; // one hangs crooked
    sign.castShadow = true;
    group.add(sign);
  });
  // papers on boards & floor
  const pm = new THREE.MeshStandardMaterial({ map: paperTexture(), roughness: 0.9, side: THREE.DoubleSide });
  const paperGeos = [];
  rooms.forEach((r) => {
    for (let k = 0; k < 6; k++) {
      const g = new THREE.PlaneGeometry(0.21, 0.29);
      g.rotateZ(rnd(-0.15, 0.15)); g.rotateY(Math.PI / 2);
      g.translate(-CW + 0.055, 1.55 + rnd(-0.35, 0.35), r.z0 - 4.5 + rnd(-0.95, 0.95));
      paperGeos.push(g);
    }
  });
  for (let k = 0; k < 40; k++) {
    const g = new THREE.PlaneGeometry(0.21, 0.29);
    g.rotateX(-Math.PI / 2); g.rotateY(rnd(0, 6.28));
    g.translate(rnd(-1.4, 1.4), 0.003 + k * 0.0001, rnd(Z_END + 1, Z_IN - 1));
    paperGeos.push(g);
  }
  const papers = new THREE.Mesh(mergeGeometries(paperGeos), pm);
  papers.receiveShadow = true; group.add(papers);

  // coat rack (it's what the player will mistake the creature for)
  const rackPos = new THREE.Vector3(-CW + 0.35, 0, -21.5);
  B.box(darkMetal, rackPos.x, 0.9, rackPos.z, 0.03, 1.8, 0.03);
  B.box(darkMetal, rackPos.x, 0.02, rackPos.z, 0.4, 0.03, 0.04);
  B.box(darkMetal, rackPos.x, 0.02, rackPos.z, 0.04, 0.03, 0.4);
  for (let k = 0; k < 4; k++) B.box(darkMetal, rackPos.x + Math.cos(k * 1.57) * 0.1, 1.75, rackPos.z + Math.sin(k * 1.57) * 0.1, 0.2, 0.02, 0.02, { rot: [0, k * 1.57, 0.5] });
  // an old coat hanging on it
  B.box(new THREE.MeshStandardMaterial({ color: 0x1e1b19, roughness: 0.95 }), rackPos.x + 0.06, 1.35, rackPos.z, 0.12, 0.8, 0.42, { rot: [0, 0, 0.08] });

  // fluorescent fixtures
  const tubeOff = new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.3, emissive: 0x000000 });
  const flick = [];
  for (let z = Z_IN - 3; z > Z_END + 2; z -= 4) {
    const hang = Math.random() < 0.12;
    B.box(darkMetal, 0, CH - 0.05, z, 0.3, 0.06, 1.25, hang ? { rot: [0.5, 0, 0.2] } : {});
    if (!hang) B.box(tubeOff, 0, CH - 0.1, z, 0.06, 0.04, 1.2, { tile: 1 });
  }
  for (const z of [-14.0, -31.0]) {
    const tm = new THREE.MeshStandardMaterial({ color: 0xbcc6c8, emissive: 0xcfe4ff, emissiveIntensity: 1.2, roughness: 0.3 });
    const tube = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 1.2), tm);
    tube.position.set(0, CH - 0.1, z); group.add(tube);
    const pl = new THREE.PointLight(0xbcd2ff, 2.2, 7.5, 2);
    pl.position.set(0, CH - 0.35, z);
    group.add(pl);
    flick.push({ light: pl, mat: tm, base: 2.2, t: Math.random() * 10, on: true });
  }

  // ---------------- outside: ground + sky ----------------
  B.box(M.concrete, 30, -0.25, zc, 56, 0.1, 120, { tile: 3 });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(220, 70), new THREE.MeshBasicMaterial({ map: nightSkyTexture(), fog: false, color: 0x8a90a0 }));
  sky.position.set(60, 22, zc); sky.rotation.y = -Math.PI / 2;
  group.add(sky);

  // ---------------- outside the entrance: the schoolyard and the front gate ----------------
  const YARD_Z = 62;
  B.box(M.concrete, 0, -0.1, (Z_IN + YARD_Z + 4) / 2, 40, 0.2, YARD_Z + 4 - Z_IN, { tile: 3 });
  B.box(M.plaster, -11.0, 4, Z_IN + 0.25, 18.8, 8, 0.3, { collide: true });             // building facade
  B.box(M.plaster, 11.0, 4, Z_IN + 0.25, 18.8, 8, 0.3, { collide: true });
  B.box(M.plaster, 0, 5.5, Z_IN + 0.25, 3.2, 5, 0.1);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.6, metalness: 0.6 });
  for (const x of [-15, 15]) { // side fences
    B.box(railMat, x, 0.9, (Z_IN + YARD_Z) / 2, 0.05, 0.05, YARD_Z - Z_IN);
    B.box(railMat, x, 1.7, (Z_IN + YARD_Z) / 2, 0.05, 0.05, YARD_Z - Z_IN);
    for (let z = Z_IN + 1; z < YARD_Z; z += 2.5) B.box(railMat, x, 0.9, z, 0.06, 1.8, 0.06);
    B.colliders.push({ x0: x - 0.2, x1: x + 0.2, z0: Z_IN, z1: YARD_Z + 4 });
  }
  for (const [x0, x1] of [[-15, -2.2], [2.2, 15]]) { // front wall either side of the gate
    B.box(M.concrete, (x0 + x1) / 2, 0.8, YARD_Z, x1 - x0, 1.6, 0.3, { collide: true });
  }
  for (const x of [-2.2, 2.2]) B.box(M.concrete, x, 1.3, YARD_Z, 0.5, 2.6, 0.5, { collide: true });
  const gateBars = new THREE.Group();   // the iron school gate, left ajar
  for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.8, 0.03), railMat); b.position.set(-1.9 + k * 0.2, 0.95, 0); gateBars.add(b); }
  const gbar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.04), railMat); gbar.position.set(-1.1, 1.75, 0); gateBars.add(gbar);
  gateBars.position.set(0, 0, YARD_Z); gateBars.rotation.y = 0.9; group.add(gateBars);
  // dead trees along the fence
  const bark = new THREE.MeshStandardMaterial({ color: 0x0e0b09, roughness: 1 });
  for (let i = 0; i < 10; i++) {
    const x = (i % 2 ? 1 : -1) * (12 + Math.random() * 2), z = Z_IN + 6 + i * 5.3;
    B.box(bark, x, 2.2, z, 0.25, 4.4, 0.25, { collide: true });
    for (let b = 0; b < 4; b++) B.box(bark, x + (Math.random() - 0.5) * 1.2, 3.4 + b * 0.5, z + (Math.random() - 0.5) * 1.2, 0.08, 1.4, 0.08, { rot: [Math.random() - 0.5, 0, (Math.random() - 0.5) * 1.6] });
  }
  // a broken lamp post halfway across
  B.box(railMat, -5, 2.5, 30, 0.12, 5, 0.12, { collide: true });
  B.box(railMat, -4.6, 4.95, 30, 0.9, 0.1, 0.2, { rot: [0, 0, -0.2] });

  B.build(group);
  const sky2 = new THREE.Mesh(new THREE.PlaneGeometry(320, 90), sky.material);
  sky2.position.set(0, 26, 150); sky2.rotation.y = Math.PI; group.add(sky2);

  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0e1215, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.22, depthWrite: false });
  const glass = new THREE.Mesh(mergeGeometries(glassGeo), glassMat);
  glass.renderOrder = 2;
  group.add(glass);

  // ---------------- doors (dynamic) ----------------
  for (const oz of openings) {
    const dg = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.1, 1.0), M.door);
    panel.position.y = 1.05;
    panel.castShadow = panel.receiveShadow = true;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.5, 0.4), blackMat);
    win.position.set(0, 1.62, -0.12);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.03), darkMetal);
    handle.position.set(0, 1.0, 0.42);
    dg.add(panel, win, handle);
    dg.position.set(-CW - 0.04, 0, oz);
    group.add(dg);
    const door = { group: dg, z: oz, open: 0, target: 0, closedZ: oz, collider: { x0: -CW - 0.2, x1: -CW + 0.05, z0: oz - 0.5, z1: oz + 0.5 }, wasSeenOpen: false };
    doors.push(door);
  }
  // one door starts ajar
  doors[3].open = doors[3].target = 0.35;

  // ---------------- moon light ----------------
  const hemi = new THREE.HemisphereLight(0x1a2233, 0x050403, 0.12);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x8ea4d8, 1.25);
  moon.position.set(22, 16, -14);
  moon.target.position.set(0, 0, -20);
  moon.castShadow = true;
  const ms = quality === 'high' ? 2048 : 1024;
  moon.shadow.mapSize.set(ms, ms);
  const sc = moon.shadow.camera;
  sc.left = -30; sc.right = 30; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 70;
  moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.03;
  moon.shadow.autoUpdate = false; moon.shadow.needsUpdate = true;
  scene.add(moon, moon.target);

  // pickups / interactables
  const interact = [];
  const phone = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.01, 0.155), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.25, metalness: 0.5 }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.14), new THREE.MeshBasicMaterial({ color: 0x2a3a55, toneMapped: true }));
  scr.rotation.x = -Math.PI / 2; scr.position.y = 0.0055;
  phone.add(body, scr);
  phone.position.set(0.55, 0.006, -42.6); phone.rotation.y = 0.6;
  group.add(phone);
  const phoneLight = new THREE.PointLight(0x7aa0ff, 0.0, 2.2, 2);
  phoneLight.position.set(0.55, 0.15, -42.6);
  group.add(phoneLight);
  interact.push({ kind: 'phone', obj: phone, pos: phone.position, screen: scr, light: phoneLight, label: '폰 줍기' });

  const batMat = new THREE.MeshStandardMaterial({ color: 0xb08a2a, roughness: 0.35, metalness: 0.7 });
  const batGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.07, 12);
  for (const [x, y, z] of [[CW - 0.05, 0.99, -8.2], [CW - 0.05, 0.99, -29.5], [-1.0, 0.02, -35.2]]) {
    const b = new THREE.Mesh(batGeo, batMat);
    b.position.set(x, y + 0.016, z); b.rotation.z = Math.PI / 2; b.rotation.y = Math.random() * 3;
    b.castShadow = true; group.add(b);
    interact.push({ kind: 'battery', obj: b, pos: b.position, label: '건전지 줍기' });
  }
  interact.push({ kind: 'gate', obj: null, pos: new THREE.Vector3(0, 1.0, Z_IN - 0.1), label: '정문' });

  // spots for the creature: inside rooms near doors, end stairs, dark corners
  const hideSpots = [];
  for (const oz of openings) hideSpots.push(new THREE.Vector3(-CW - 1.4, 0, oz));
  hideSpots.push(new THREE.Vector3(0.8, 0, Z_END - 1.0));
  const mimicSpots = [
    { pos: new THREE.Vector3(rackPos.x + 0.05, 0, rackPos.z - 0.55), rack: true },
    { pos: new THREE.Vector3(-CW + 0.35, 0, -36.6) },
    { pos: new THREE.Vector3(CW - 0.35, 0, -17.2) },
    { pos: new THREE.Vector3(CW - 0.35, 0, -4.4) },
  ];

  return {
    group, doors, flick, moon, hemi, interact, leaves, chain, padlocks, gateCollider, YARD_Z, hideSpots, mimicSpots, glass, rooms, bays, broken, hidePlaces, lockerDoors,
    staticColliders: B.colliders, staticBlockers: B.blockers,
    spawn: new THREE.Vector3(0, 0, 0.6), spawnYaw: 0,
    bounds: { x0: -CW, x1: CW, z0: Z_END, z1: Z_IN },
    CW, CH, Z_IN, Z_END,
  };
}

// 2D helpers ----------------------------------------------------------------
export function segBlocked(ax, az, bx, bz, boxes) {
  const dx = bx - ax, dz = bz - az;
  for (const b of boxes) {
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < 1e-9) { if (ax < b.x0 || ax > b.x1) continue; }
    else {
      let ta = (b.x0 - ax) / dx, tb = (b.x1 - ax) / dx; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue;
    }
    if (Math.abs(dz) < 1e-9) { if (az < b.z0 || az > b.z1) continue; }
    else {
      let ta = (b.z0 - az) / dz, tb = (b.z1 - az) / dz; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue;
    }
    if (t1 > 0.001 && t0 < 0.999) return true;
  }
  return false;
}
