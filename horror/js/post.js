import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

// film grain, vignette, slight chromatic aberration, scare flash / blackout
const FX = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.07 }, uVig: { value: 1.0 },
    uCA: { value: 0.0015 }, uFlash: { value: 0 }, uBlack: { value: 0 }, uDesat: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uGrain, uVig, uCA, uFlash, uBlack, uDesat; uniform vec2 uRes;
    varying vec2 vUv;
    float h(vec2 p){ p = fract(p*vec2(443.897,441.423)); p += dot(p, p.yx+19.19); return fract((p.x+p.y)*p.x); }
    void main(){
      vec2 c = vUv - 0.5; float r2 = dot(c,c);
      vec2 off = c * uCA * (1.0 + r2*6.0);
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      float l = dot(col, vec3(0.299,0.587,0.114));
      col = mix(col, vec3(l), 0.18 + uDesat);           // bleak, slightly desaturated grade
      col *= vec3(0.96, 1.0, 1.04);
      float v = 1.0 - smoothstep(0.18, 0.85, r2 * uVig * 2.2);
      col *= mix(0.25, 1.0, v);
      float t = floor(uTime * 24.0);
      float g = h(vUv * uRes + t * 13.17) - 0.5;
      col += g * uGrain * (1.15 - l);                     // grain stronger in shadows
      col = mix(col, vec3(0.85,0.85,0.8), uFlash);
      col *= 1.0 - uBlack;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, quality, hideForAO) {
    this.renderer = renderer;
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.gtao = null;
    if (quality !== 'low') {
      const g = new GTAOPass(scene, camera, size.x, size.y);
      g.output = GTAOPass.OUTPUT.Default;
      g.blendIntensity = quality === 'high' ? 1.0 : 0.85;
      g.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: quality === 'high' ? 16 : 8 });
      g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: quality === 'high' ? 16 : 8 });
      // translucent beam / dust must not write AO
      const orig = g.render.bind(g);
      g.render = (...a) => { hideForAO.forEach((o) => { o.userData._v = o.visible; o.visible = false; }); orig(...a); hideForAO.forEach((o) => { o.visible = o.userData._v; }); };
      // ...but they must still appear in the final image: the RenderPass already drew them into readBuffer.
      this.composer.addPass(g);
      this.gtao = g;
    }
    if (quality === 'high') {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.35, 0.6, 0.9);
      this.composer.addPass(this.bloom);
    }
    this.composer.addPass(new OutputPass());
    // anti-aliasing (the composer renders without MSAA)
    if (quality === 'low') { this.fxaa = new ShaderPass(FXAAShader); this.composer.addPass(this.fxaa); }
    else { this.smaa = new SMAAPass(size.x, size.y); this.composer.addPass(this.smaa); }
    this.fx = new ShaderPass(FX);
    this.composer.addPass(this.fx);
    this.u = this.fx.uniforms;
  }
  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.u.uRes.value.set(w * pr, h * pr);
    if (this.fxaa) this.fxaa.material.uniforms.resolution.value.set(1 / (w * pr), 1 / (h * pr));
  }
  render(time) { this.u.uTime.value = time; this.composer.render(); }
}
