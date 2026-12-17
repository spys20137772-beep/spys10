// The run: find the phone -> the gate slams -> 3 keys (random spots) -> unlock the padlocks
// (no flashlight while you work, your back is open) -> sprint across the yard -> ending.
import * as THREE from 'three';

const R = (a, b) => a + Math.random() * (b - a);

function glintTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,240,200,1)'); rg.addColorStop(0.15, 'rgba(255,220,150,0.6)'); rg.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,235,190,0.8)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(32, 4); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(60, 32); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function keyMesh() {
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a3a, roughness: 0.3, metalness: 0.9, emissive: 0x2a1c05, emissiveIntensity: 0.6 });
  const k = new THREE.Group();
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 8, 16), brass); bow.position.x = -0.035;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 8), brass); shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.012;
  const bit = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.004), brass); bit.position.set(0.036, -0.008, 0);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.002), new THREE.MeshStandardMaterial({ color: 0x8a2a22, roughness: 0.8 })); tag.position.set(-0.06, -0.01, 0); tag.rotation.z = 0.4;
  k.add(bow, shaft, bit, tag);
  k.rotation.x = -Math.PI / 2;
  k.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return k;
}

export class Progress {
  constructor(game) {
    this.g = game;
    this.stage = 'phone';       // phone | keys | unlock | escape | ending
    this.keys = 0;
    this.keyItems = [];
    this.unlockP = 0;           // 0..3 padlocks
    this.unlocking = false; this.releaseT = 0; this.unlockStarted = false;
    this.time = 0;
    this.glintTex = glintTexture();
    this.escapeChaseStarted = false;
  }
  objective() {
    switch (this.stage) {
      case 'phone': return '두고 온 폰 찾기';
      case 'keys': return `열쇠 찾기 ${this.keys}/3`;
      case 'unlock': return '정문 자물쇠 풀기 (조사 버튼을 누르고 있기)';
      case 'escape': return '교문까지 달려';
      default: return '';
    }
  }
  // candidate hiding places for keys, grouped so the three end up in different parts of the school
  spots() {
    const L = this.g.level, out = [];
    for (const r of L.rooms) {
      out.push({ area: 'room' + r.name, pos: new THREE.Vector3(-5.3 + R(-0.4, 0.4), 0.785, r.z0 - 1.6 + R(-0.15, 0.15)) });      // on the teacher's desk
      out.push({ area: 'room' + r.name, pos: new THREE.Vector3(-8.6, 0.02, r.z0 - R(6.5, 8.5)) });                                   // back corner floor
    }
    L.bays.forEach((bz, i) => { if (i % 3 === 1) out.push({ area: 'sill' + (i < 8 ? 'a' : 'b'), pos: new THREE.Vector3(L.CW - 0.07, 0.995, bz + R(-0.8, 0.8)) }); });
    out.push({ area: 'stairs', pos: new THREE.Vector3(0.9, 0.02, L.Z_END + 0.85) });
    out.push({ area: 'shoes', pos: new THREE.Vector3(-L.CW + 0.2, 1.51, 1.0) });
    out.push({ area: 'hall', pos: new THREE.Vector3(0.95, 0.755, -31.8) });
    L.lockerDoors.forEach((pl, i) => out.push({ area: 'locker', locker: pl, pos: new THREE.Vector3(pl.cam.x, 0.04, pl.cam.z) }));
    return out;
  }
  spawnKeys() {
    const all = this.spots().sort(() => Math.random() - 0.5), used = new Set(), pick = [];
    for (const s of all) { if (used.has(s.area)) continue; used.add(s.area); pick.push(s); if (pick.length === 3) break; }
    const g = this.g;
    for (const s of pick) {
      const obj = keyMesh(); obj.position.copy(s.pos); obj.rotation.z = R(0, 6.28);
      const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glintTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2a8, fog: false }));
      glint.scale.setScalar(0.16); glint.position.copy(s.pos).add(new THREE.Vector3(0, 0.03, 0));
      if (s.locker) glint.position.set(s.locker.cam.x + 0.235, 1.55, s.locker.cam.z);   // something glints behind the locker vent
      g.scene.add(obj, glint);
      const item = { kind: 'key', obj, glint, pos: obj.position, label: '열쇠 줍기', locker: s.locker || null, ph: Math.random() * 6 };
      if (s.locker) s.locker.key = item; else g.level.interact.push(item);
      this.keyItems.push(item);
    }
  }
  pickKey(item) {
    const g = this.g;
    item.done = true; item.obj.visible = false; item.glint.visible = false;
    if (item.locker) item.locker.key = null;
    this.keys++;
    g.audio.play('pickup', { vol: 0.8 });
    const lines = ['하나… 두 개 더.', '…불이 나갔어. 하나 남았어.', '다 모았다. 정문으로.'];
    g.subtitle(lines[this.keys - 1], 3.5);
    if (this.keys >= 1) { g.monster.footRef = 4; g.footVolMul = 1.5; }                         // footsteps carry from far away
    if (this.keys >= 2) {                                                                   // corridor lights die, it stands the light longer
      for (const f of g.level.flick) { f.base = 0; }
      g.audio.play('thud', { vol: 0.6 });
      g.monster.lightResist = 0.45; g.monster.chaseLightResist = 1.8;
    }
    if (this.keys >= 3) { g.flash.alwaysFlicker = 0.22; this.stage = 'unlock'; }            // the flashlight won't stop flickering
    g.showObjective();
  }
  // E pressed on the gate
  gate() {
    const g = this.g;
    if (this.stage === 'phone') { g.subtitle('폰부터 찾아야 해.', 2.5); return; }
    if (this.stage === 'keys') { g.subtitle(`잠겼어. 쇠사슬에 자물쇠가 세 개… 열쇠가 필요해. (${this.keys}/3)`, 3.5); g.audio.play('rattle', { vol: 0.8 }); g.noise(g.player.pos, 6); return; }
    if (this.stage === 'unlock') this.beginUnlock();
  }
  beginUnlock() {
    const g = this.g;
    this.unlocking = true; this.releaseT = 0;
    g.player.locked = true;
    g.player.lookOverride = { target: new THREE.Vector3(0, 0.95, g.level.Z_IN), k: 6 };
    g.flash.forcedOff = true;          // both hands on the locks: the flashlight goes in your pocket
    g.subtitle('손전등을 내려놓고 자물쇠를 푼다…', 2.5);
    if (!this.unlockStarted) {
      this.unlockStarted = true;
      // it heard the chain. It's coming down the corridor behind you.
      const m = g.monster; m.active = true;
      m.placeAt(new THREE.Vector3(0, 0, g.level.Z_IN - 26), 0);
      m.noiseTarget.set(0, 0, g.level.Z_IN - 1.5); m.setState('investigate'); m.waitT = 0;
      g.director.quiet(60);
    }
  }
  endUnlock() {
    const g = this.g;
    this.unlocking = false;
    g.player.locked = false; g.player.lookOverride = null;
    g.flash.forcedOff = false;
  }
  openGate() {
    const g = this.g, L = g.level;
    this.endUnlock();
    this.stage = 'escape';
    L.chain.visible = false;
    const i = L.staticColliders.indexOf(L.gateCollider); if (i >= 0) L.staticColliders.splice(i, 1);
    this.gateOpen = 0;
    g.audio.play('rattle', { vol: 1 }); g.audio.play('slam', { vol: 0.7, delay: 0.3 });
    g.noise(g.player.pos, 30);
    g.subtitle('열렸다… 뛰어!', 3);
    g.flash.alwaysFlicker = 0.4;
    g.player.stamina = 1;
    g.showObjective();
  }
  update(dt, inp) {
    const g = this.g, L = g.level, p = g.player;
    if (this.stage !== 'ending') this.time += dt;
    // keys glint so they can be found in the dark
    for (const k of this.keyItems) {
      if (k.done) continue;
      k.ph += dt;
      const lit = g.flash.isLit(k.glint.position, g.blockers(), 0.2);
      const base = 0.35 + 0.65 * Math.max(0, Math.sin(k.ph * 2.2)) ** 8;
      k.glint.material.opacity = Math.min(1, base * (lit ? 1.6 : 0.55));
      k.glint.scale.setScalar(0.12 + 0.08 * base);
    }
    // key hidden in a locker: you find it when you climb in
    if (p.hidden && p.hidden.key && !p.hidden.key.done) { const it = p.hidden.key; setTimeout(() => { if (!it.done) { g.subtitle('여기 있었네…', 2); this.pickKey(it); } }, 700); p.hidden.key = null; }
    // padlocks: hold the use button
    if (this.unlocking) {
      if (inp.holdUse) {
        this.releaseT = 0;
        const before = Math.floor(this.unlockP);
        this.unlockP = Math.min(3, this.unlockP + dt / 2.6);
        if (Math.floor(this.unlockP) > before) {
          const k = Math.floor(this.unlockP);
          L.padlocks[k - 1].visible = false;
          g.audio.play('clank', { vol: 0.7 }); g.noise(L.padlocks[0].getWorldPosition(new THREE.Vector3()), 9);
          if (k < 3) g.subtitle(['하나 풀렸다.', '두 개…'][k - 1], 1.6);
        }
        if (Math.random() < dt * 2.5) g.audio.play('pickup', { vol: 0.3, rate: 0.7 + Math.random() * 0.3 });
        if (this.unlockP >= 3) this.openGate();
      } else {
        this.releaseT += dt;
        if (this.releaseT > 0.35) this.endUnlock();
      }
    }
    // gate leaves swing open
    if (this.stage === 'escape' || this.stage === 'ending') {
      this.gateOpen = Math.min(1, (this.gateOpen || 0) + dt * 1.5);
      for (const lf of L.leaves) lf.hinge.rotation.y = lf.side * 1.5 * this.gateOpen;
    }
    // the run across the yard: light does nothing now
    if (this.stage === 'escape') {
      const m = g.monster;
      m.outdoor = true; m.lightImmune = true;
      if (!this.escapeChaseStarted && p.pos.z > L.Z_IN + 3) {
        this.escapeChaseStarted = true;
        m.active = true;
        m.placeAt(new THREE.Vector3(0, 0, L.Z_IN - 1.5), 0);
        m.setState('chase'); m.stateT = 0.5; m.lastKnown.copy(p.pos);
        g.audio.play('sting', { pos: m.chest(new THREE.Vector3()).clone(), vol: 1.0, ref: 3 });
        g.player.shake = 0.6;
      }
      if (p.pos.z > L.YARD_Z - 0.5) this.finish();
    }
  }
  finish() {
    const g = this.g;
    if (this.stage === 'ending') return;
    this.stage = 'ending';
    g.monster.hide(); g.monster.active = false;
    g.player.locked = true;
    g.audio.stopMusic(1);
    g.ending(this.time);
  }
}
