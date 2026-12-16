import * as THREE from 'three';
import { flashlightCookie } from './textures.js?v=1797434008';
import { segBlocked } from './level.js?v=1797434008';

const BEAM_VS = /* glsl */`
varying float vAlong; varying vec3 vN; varying vec3 vV; varying vec3 vW;
uniform float uLen;
void main(){
  vAlong = -position.z / uLen;
  vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
  vec4 mv = viewMatrix * w; vV = mv.xyz;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;
const BEAM_FS = /* glsl */`
varying float vAlong; varying vec3 vN; varying vec3 vV; varying vec3 vW;
uniform float uInt; uniform float uTime;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  float edge = pow(abs(dot(normalize(vN), normalize(-vV))), 2.0);
  float fade = pow(1.0 - vAlong, 1.7) * smoothstep(0.0, 0.08, vAlong);
  float nz = 0.6 + 0.4 * n3(vW * 1.3 + vec3(0.0, uTime * 0.12, uTime * 0.05));
  float a = uInt * edge * fade * nz * 0.055;
  gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * a, 1.0);
}`;

const DUST_VS = /* glsl */`
attribute vec3 seed; attribute float sz;
uniform vec3 uCenter; uniform vec3 uBox; uniform float uTime;
uniform vec3 uLPos; uniform vec3 uLDir; uniform float uCosO; uniform float uCosI; uniform float uInt; uniform float uScale;
uniform vec3 uMoonDir; uniform float uBay0; uniform float uCW;
varying float vB; varying float vM;
void main(){
  vec3 drift = vec3(sin(uTime*0.13+seed.y*6.0)*0.25, -uTime*0.018 + sin(uTime*0.21+seed.x*9.0)*0.15, cos(uTime*0.11+seed.z*7.0)*0.25);
  vec3 p = mod(position + drift - uCenter + uBox*0.5, uBox) - uBox*0.5 + uCenter;
  vec3 L = p - uLPos; float d = length(L);
  float c = dot(L/d, uLDir);
  float cone = smoothstep(uCosO, uCosI, c);
  vB = cone * uInt / (1.0 + d*d*0.35) * smoothstep(0.25, 0.7, d);
  // also glow faintly where the moonlight comes through a window
  float tm = (uCW - p.x) / max(1e-3, -uMoonDir.x);
  vec3 q = p - uMoonDir * tm;
  float zz = mod(q.z - uBay0 + 1.5, 3.0) - 1.5;
  vM = step(0.0, tm) * step(0.97, q.y) * step(q.y, 2.53) * step(abs(zz), 1.15) * step(p.x, uCW) * 0.22;
  vec4 mv = viewMatrix * vec4(p,1.0);
  gl_PointSize = sz * uScale / max(0.2, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const DUST_FS = /* glsl */`
varying float vB; varying float vM;
void main(){
  vec2 q = gl_PointCoord - 0.5; float r = dot(q,q);
  float s = 1.0 - smoothstep(0.0, 0.25, r);
  float a = s * vB, m = s * vM;
  if (a + m < 0.002) discard;
  gl_FragColor = vec4(vec3(1.0,0.93,0.82) * a * 0.9 + vec3(0.55,0.65,0.9) * m, 1.0);
}`;

export class Flashlight {
  constructor(scene, camera, quality, opts) {
    this.camera = camera;
    this.on = true;
    this.battery = 1;
    this.level = 1;          // current output 0..1
    this.reduceFlicker = !!opts.reduceFlicker;
    this.script = [];        // scripted flicker [ [dur, level], ... ]
    this.forcedOff = false;  // e.g. while unlocking (later)
    this.alwaysFlicker = 0;  // 0..1 chance weighting (3 keys stage)
    this.q = camera.quaternion.clone();
    this.pos = new THREE.Vector3();
    this.dir = new THREE.Vector3(0, 0, -1);
    this.angle = 0.43;
    this.range = 24;
    this.baseIntensity = 120;

    const spot = new THREE.SpotLight(0xfff0d8, this.baseIntensity, this.range, this.angle, 0.55, 2);
    spot.map = flashlightCookie();
    spot.castShadow = true;
    const sm = quality === 'high' ? 1024 : 512;
    spot.shadow.mapSize.set(sm, sm);
    spot.shadow.bias = -0.00015; spot.shadow.normalBias = 0.02;
    spot.shadow.camera.near = 0.15; spot.shadow.camera.far = this.range;
    spot.shadow.focus = 1;
    scene.add(spot, spot.target);
    this.spot = spot;

    // faint bounce so the area right around you isn't pitch black
    this.bounce = new THREE.PointLight(0xffe6c8, 0.0, 5, 2);
    scene.add(this.bounce);

    // volumetric-ish beam
    const L = 9, R = Math.tan(this.angle) * L;
    const cg = new THREE.ConeGeometry(R, L, 40, 1, true);
    cg.translate(0, -L / 2, 0); cg.rotateX(Math.PI / 2);
    this.beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VS, fragmentShader: BEAM_FS,
      uniforms: { uLen: { value: L }, uInt: { value: 1 }, uTime: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    this.beam = new THREE.Mesh(cg, this.beamMat);
    this.beam.frustumCulled = false;
    this.beam.renderOrder = 5;
    scene.add(this.beam);

    // dust motes floating in the beam
    const N = quality === 'high' ? 1800 : quality === 'mid' ? 900 : 380;
    const box = new THREE.Vector3(9, 3.2, 9);
    const pos = new Float32Array(N * 3), seed = new Float32Array(N * 3), sz = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = Math.random() * box.x; pos[i * 3 + 1] = Math.random() * box.y; pos[i * 3 + 2] = Math.random() * box.z;
      seed[i * 3] = Math.random(); seed[i * 3 + 1] = Math.random(); seed[i * 3 + 2] = Math.random();
      sz[i] = 0.6 + Math.random() * 1.8;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dg.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
    dg.setAttribute('sz', new THREE.BufferAttribute(sz, 1));
    this.dustMat = new THREE.ShaderMaterial({
      vertexShader: DUST_VS, fragmentShader: DUST_FS,
      uniforms: {
        uCenter: { value: new THREE.Vector3() }, uBox: { value: box }, uTime: { value: 0 },
        uLPos: { value: new THREE.Vector3() }, uLDir: { value: new THREE.Vector3() },
        uCosO: { value: Math.cos(this.angle) }, uCosI: { value: Math.cos(this.angle * 0.55) }, uInt: { value: 1 }, uScale: { value: 3 },
        uMoonDir: { value: new THREE.Vector3(-22, -16, -6).normalize() }, uBay0: { value: 0.4 }, uCW: { value: 1.65 },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.dust = new THREE.Points(dg, this.dustMat);
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 6;
    scene.add(this.dust);
    this.t = 0; this.flickT = 0; this.flickV = 1;
  }
  setPixelScale(s) { this.dustMat.uniforms.uScale.value = s; }
  toggle() { this.on = !this.on; return this.on; }
  flicker(seq) {
    // seq: [[dur, level], ...]
    this.script = this.reduceFlicker ? [[seq.reduce((a, s) => a + s[0], 0), 0.35]] : seq.map((s) => s.slice());
  }
  // is a world point inside the lit cone (and visible)?
  isLit(p, blockers, minLevel = 0.3) {
    if (this.level < minLevel) return false;
    const d = p.clone().sub(this.pos);
    const dist = d.length();
    if (dist > this.range * 0.85) return false;
    d.divideScalar(dist);
    if (d.dot(this.dir) < Math.cos(this.angle * 0.92)) return false;
    return !segBlocked(this.pos.x, this.pos.z, p.x, p.z, blockers);
  }
  update(dt, player, time) {
    this.t += dt;
    // lag behind view
    const k = 1 - Math.exp(-dt * 10.5);
    this.q.slerp(this.camera.quaternion, k);
    const sway = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      Math.sin(player.bob * 2) * 0.012 * player.bobAmt, Math.cos(player.bob) * 0.018 * player.bobAmt, 0));
    const q = this.q.clone().multiply(sway);
    const off = new THREE.Vector3(0.17, -0.2, -0.05).applyQuaternion(this.camera.quaternion);
    this.pos.copy(this.camera.position).add(off);
    this.dir.set(0, 0, -1).applyQuaternion(q);

    // battery
    if (this.on && !this.forcedOff) this.battery = Math.max(0, this.battery - dt / 300);
    let target = this.on && !this.forcedOff ? 1 : 0;
    if (target && this.battery < 0.2) target *= 0.45 + this.battery * 2.75;
    if (target && this.battery <= 0) target = 0.06;

    // flicker sources
    if (target > 0) {
      const lowBat = this.battery < 0.2 ? (0.2 - this.battery) * 5 : 0;
      const chance = Math.max(lowBat * 0.9, this.alwaysFlicker);
      this.flickT -= dt;
      if (this.flickT <= 0) {
        if (Math.random() < chance) {
          this.flickV = this.reduceFlicker ? 0.55 : Math.random() < 0.5 ? 0.0 : 0.25;
          this.flickT = 0.04 + Math.random() * 0.12;
        } else { this.flickV = 1; this.flickT = 0.15 + Math.random() * 0.6; }
      }
      target *= this.flickV;
    }
    if (this.script.length) {
      const s = this.script[0];
      target = this.on ? s[1] : 0;
      s[0] -= dt;
      if (s[0] <= 0) this.script.shift();
    }
    const kk = this.reduceFlicker ? 1 - Math.exp(-dt * 14) : 1 - Math.exp(-dt * 60);
    this.level += (target - this.level) * kk;
    const lv = this.level;
    const spot = this.spot;
    spot.position.copy(this.pos);
    spot.target.position.copy(this.pos).addScaledVector(this.dir, 6);
    spot.intensity = this.baseIntensity * lv;
    this.bounce.position.copy(this.pos).addScaledVector(this.dir, 1.2);
    this.bounce.intensity = 0.35 * lv;
    this.beam.position.copy(this.pos);
    this.beam.quaternion.copy(q);
    this.beam.visible = lv > 0.02;
    this.beamMat.uniforms.uInt.value = lv;
    this.beamMat.uniforms.uTime.value = time;
    const du = this.dustMat.uniforms;
    du.uCenter.value.copy(this.camera.position).addScaledVector(this.dir, 2.5);
    du.uTime.value = time; du.uLPos.value.copy(this.pos); du.uLDir.value.copy(this.dir); du.uInt.value = lv;
  }
}
