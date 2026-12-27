// Small tools everything else is built from: easing, tracks, materials, a geometry builder and solid lettering.
import * as T from 'three';
import { RoundedBoxGeometry } from './lib/RoundedBoxGeometry.js';
import { mergeGeometries } from './lib/BufferGeometryUtils.js';
import { GLYPHS } from './shapes.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, k) => a + (b - a) * k;
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const pulse = (a, b, c, d, x) => ss(a, b, x) * (1 - ss(c, d, x));       // up from a to b, down from c to d
export const back = x => { x = clamp(x); const c = 1.5; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
export const V = (x, y, z) => new T.Vector3(x, y, z);
export const random = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// A track of keyframes [[time, value, value…], …] that eases through every key and never overshoots
export class Track {
  constructor(keys) {
    this.k = keys; const n = keys.length, m = keys[0].length - 1; this.m = m; this.s = keys.map(() => new Array(m).fill(0));
    for (let c = 1; c <= m; c++) for (let i = 1; i < n - 1; i++) {
      const a = (keys[i][c] - keys[i - 1][c]) / (keys[i][0] - keys[i - 1][0]), b = (keys[i + 1][c] - keys[i][c]) / (keys[i + 1][0] - keys[i][0]);
      this.s[i][c - 1] = a * b <= 0 ? 0 : 3 * Math.sign(a) * Math.min(Math.abs(a), Math.abs(b), Math.abs(a + b) / 3 * 1.0);
    }
    this.o = new Array(m).fill(0);
  }
  at(t) {
    const k = this.k, n = k.length, o = this.o; let i = 0; while (i < n - 2 && t > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], x = clamp((t - k[i][0]) / h), x2 = x * x, x3 = x2 * x;
    for (let c = 0; c < this.m; c++) o[c] = (2 * x3 - 3 * x2 + 1) * k[i][c + 1] + (x3 - 2 * x2 + x) * h * this.s[i][c] + (3 * x2 - 2 * x3) * k[i + 1][c + 1] + (x3 - x2) * h * this.s[i + 1][c];
    return this.m === 1 ? o[0] : o;
  }
}

// The look: light falls in hard-edged steps with a dry-brush edge, and shadow goes to ink. `box` is the room, so corners gather dark.
const NOISE = `float h3(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
// Shadow outlines: three.js scatters its samples with noise, which our hard light steps turn into frayed edges. This reads a smooth curve through the 4×4 nearest texels in four taps.
{ const key = 'shadowmap_pars_fragment', src = T.ShaderChunk[key], a = src.indexOf('float phi = interleavedGradientNoise', src.indexOf('float getShadow( sampler2DShadow')), b = src.indexOf('* 0.2;', a); if (a > 0 && b > a) T.ShaderChunk[key] = src.slice(0, a) + `vec2 sp = shadowCoord.xy * shadowMapSize - .5, sf = fract( sp ); sp -= sf; vec2 s2 = sf * sf, s3 = s2 * sf, w0 = ( 1. - 3. * sf + 3. * s2 - s3 ) / 6., w1 = ( 4. - 6. * s2 + 3. * s3 ) / 6., w3 = s3 / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, p0 = ( sp - .5 + w1 / g0 ) * texelSize, p1 = ( sp + 1.5 + w3 / g1 ) * texelSize;
				shadow = g0.y * ( g0.x * texture( shadowMap, vec3( p0, shadowCoord.z ) ) + g1.x * texture( shadowMap, vec3( p1.x, p0.y, shadowCoord.z ) ) ) + g1.y * ( g0.x * texture( shadowMap, vec3( p0.x, p1.y, shadowCoord.z ) ) + g1.x * texture( shadowMap, vec3( p1, shadowCoord.z ) ) );` + src.slice(b + 6); }
export function ink({ box, map = null, pieces = null, side, brush = 1, steps = [.07, .3, .95], flat = true, stroke = [30, 7, 30], dark = 0 } = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: !map, map, roughness: 1, metalness: 0, flatShading: flat }); if (side) m.side = side;
  const far = 1e4, u = { uLo: { value: box ? box[0] : V(-far, -far, -far) }, uHi: { value: box ? box[1] : V(far, far, far) }, uBrush: { value: brush }, uStep: { value: V(...steps) }, uStroke: { value: V(...stroke) }, ...(pieces || {}) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW,vWN;${pieces ? PIECE_HEAD : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${pieces ? PIECE_BODY : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;vWN=normalize(mat3(modelMatrix)*objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW,vWN;uniform vec3 uLo,uHi,uStep,uStroke;uniform float uBrush;${NOISE}`)
      .replace('#include <opaque_fragment>', `{vec3 al=max(diffuseColor.rgb,vec3(.012)),ir=reflectedLight.directDiffuse/al*3.14159;float l=dot(ir,vec3(.35,.45,.2));
vec3 nn=abs(normalize(vWN)),ea=exp(-max(vW-uLo,0.)*2.2)*(1.-nn),eb=exp(-max(uHi-vW,0.)*2.2)*(1.-nn);float oc=clamp((ea.x+ea.y+ea.z+eb.x+eb.y)*.6,0.,1.);
float br=(n3(vW*uStroke)-.5)*.9+(n3(vW*uStroke*3.1+7.)-.5)*.5,k=l*(1.-.45*oc)*(1.+br*.62*uBrush);
float fw=min(fwidth(k),.25)*.6;vec3 e0=min(uStep,uStep*1.06-fw),e1=max(uStep*vec3(1.16,1.12,1.1),uStep*1.06+fw);float a=smoothstep(e0.x,e1.x,k),b=smoothstep(e0.y,e1.y,k),c=smoothstep(e0.z,e1.z,k);vec3 hue=ir/max(l,.0001);
outgoingLight=totalEmissiveRadiance+reflectedLight.indirectDiffuse*(1.-.6*oc)*(1.+br*.18*uBrush)+al*hue*(a*.13+b*.27+c*.5);${dark ? 'float rim=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));outgoingLight=vec3(.006,.004,.014)+al*.012+min(al*1.5+vec3(.1,.06,.03),vec3(.5))*smoothstep(.66,.74,rim)*(.3+.7*a)*' + dark.toFixed(2) + ';' : ''}}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ink' + (pieces ? 'p' : '') + (dark ? 'd' + dark : ''); if (dark === 1) { m.userData.hands = ink({ box, brush, stroke, flat, dark: .22 }); m.userData.lit = ink({ box, brush, stroke, flat }); };
  return m;
}
// A wall made of loose pieces: each one knows its own centre, so the front of the building can fly apart and come back
const PIECE_HEAD = `attribute vec3 aC;attribute vec4 aR;uniform float uGone;uniform vec3 uFrom;uniform float uT;
vec3 turn(vec3 p,vec3 k,float a){float c=cos(a),s=sin(a);return p*c+cross(k,p)*s+k*dot(k,p)*(1.-c);}`;
const PIECE_BODY = `{float d=length((aC-uFrom)*vec3(1.,1.,.3))/17.+aR.w*.1,k=clamp((uGone*1.45-d)/.35,0.,1.);if(k>0.){vec3 ax=normalize(aR.xyz-.5+vec3(.001));float e=k*k;
vec3 p=turn(transformed-aC,ax,e*(3.+5.*aR.y))*(1.-k*k*k);vec3 away=normalize(vec3(aC.xy-uFrom.xy,0.)+vec3(.001));transformed=aC+p+away*e*(.6+aR.x)+vec3((aR.x-.5)*1.4*e,(aR.y-.25)*2.*e,e*(1.6+3.2*aR.z));}}`;

// Lit bulbs and dials. From far off a bulb is smaller than a pixel but many times brighter than white, so it blinks as the camera drifts: glowCap holds it down as the view widens
export const glowCap = { value: 20 };
export const glowMat = () => { const m = new T.MeshBasicMaterial({ vertexColors: true }); m.onBeforeCompile = s => { s.uniforms.glowCap = glowCap; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float glowCap;').replace('#include <opaque_fragment>', 'outgoingLight*=min(1.,glowCap/max(.001,max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b))));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'glow'; return m; };

// One flat panel for every pair of triangles that make a four-sided face, so light never splits a panel along its diagonal
export function facet(g) {
  const p = g.attributes.position.array, N = p.length / 9, nor = new Float32Array(p.length), cr = [], A = 1e-7;
  for (let i = 0; i < N; i++) { const o = i * 9, a = p[o + 3] - p[o], b = p[o + 4] - p[o + 1], c = p[o + 5] - p[o + 2], d = p[o + 6] - p[o], e = p[o + 7] - p[o + 1], f = p[o + 8] - p[o + 2]; cr.push([b * f - c * e, c * d - a * f, a * e - b * d]); }
  const shared = i => { let k = 0; for (let a = 0; a < 3; a++) for (let b = 3; b < 6; b++) { const x = (i * 3 + a) * 3, y = (i * 3 + b) * 3; if (Math.abs(p[x] - p[y]) + Math.abs(p[x + 1] - p[y + 1]) + Math.abs(p[x + 2] - p[y + 2]) < A) k++; } return k; }, len = v => Math.hypot(...v) || 1e-12;
  for (let i = 0; i < N;) { let n = cr[i], w = 1; if (i + 1 < N && shared(i) === 2) { const m = cr[i + 1]; if ((n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) / len(n) / len(m) > .45) { n = n.map((v, k) => v + m[k]); w = 2; } } const l = len(n); for (let v = 0; v < w * 3; v++) nor.set([n[0] / l, n[1] / l, n[2] / l], (i * 3 + v) * 3); i += w; }
  g.setAttribute('normal', new T.BufferAttribute(nor, 3)); return g;
}
// The opposite: one surface with light rolling smoothly over it
export function soften(g) { const col = g.attributes.color, p = g.attributes.position, N = new Map(), key = i => `${Math.round(p.getX(i) * 4e3)},${Math.round(p.getY(i) * 4e3)},${Math.round(p.getZ(i) * 4e3)}`; g.computeVertexNormals(); const n = g.attributes.normal, a = V(), b = V(), c = V(); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const q = key(i + k), v = N.get(q); v ? v.add(b) : N.set(q, b.clone()); } } for (let i = 0; i < p.count; i++) { a.copy(N.get(key(i))).normalize(); b.fromBufferAttribute(n, i); if (a.dot(b) > .35) n.setXYZ(i, a.x, a.y, a.z); } return g; }
// Collects simple shapes, colours them and welds them into one mesh
const E = new T.Euler(), Q = new T.Quaternion(), M = new T.Matrix4(), C = new T.Color();
let tint = random(7);
export class Build {
  constructor() { this.p = []; this.g = []; }
  put(g, col, pos = [0, 0, 0], o = {}) {
    if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv');
    M.compose(V(...pos), Q.setFromEuler(E.set(...(o.rot || [0, 0, 0]))), V(...(o.s ? (Array.isArray(o.s) ? o.s : [o.s, o.s, o.s]) : [1, 1, 1]))); g.applyMatrix4(M);
    C.set(col); if (o.glow) C.multiplyScalar(o.glow); else { const h = {}; C.getHSL(h); C.setHSL(h.h, h.s, clamp(h.l * (1 + (tint() - .5) * (o.jit ?? .1)))); }
    const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([C.r, C.g, C.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(c, 3)); (o.glow ? this.g : this.p).push(g); return this;
  }
  box(w, h, d, pos, col, o = {}) { const r = Math.min(o.r ?? 0, w / 2.2, h / 2.2, d / 2.2); return this.put(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), col, pos, o); }
  // a tapered bar: w×d at the bottom, w2×d2 at the top. slab: a flat outline given thickness
  taper(w, d, w2, d2, h, pos, col, o = {}) { const g = new T.BoxGeometry(1, h, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getY(i) > 0; p.setX(i, p.getX(i) * (u ? w2 : w) + (u ? o.dx || 0 : 0)); p.setZ(i, p.getZ(i) * (u ? d2 : d) + (u ? o.dz || 0 : 0)); } return this.put(g, col, pos, o); }
  slab(pts, th, pos, col, o = {}) { const g = new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p))), { depth: th, bevelEnabled: false }); g.translate(0, 0, -th / 2); return this.put(g, col, pos, o); }
  rock(r, s, pos, col, o = {}) { const g = new T.IcosahedronGeometry(r, o.d ?? 1), p = g.attributes.position, h = new Map(), q = random(o.seed || 3); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(4)).join(); if (!h.has(k)) h.set(k, 1 + (q() - .5) * (o.rough ?? .3)); const f = h.get(k); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } return this.put(g, col, pos, { ...o, s }); }
  cyl(a, b, h, pos, col, o = {}) { return this.put(new T.CylinderGeometry(a, b, h, o.seg || 20, 1, !!o.open), col, pos, o); }
  ball(x, y, z, pos, col, o = {}) { return this.put(new T.SphereGeometry(1, o.seg || 18, o.seg ? o.seg * .7 | 0 : 12), col, pos, { ...o, s: [x, y, z] }); }
  ring(r, t, pos, col, o = {}) { return this.put(new T.TorusGeometry(r, t, 8, o.seg || 26, o.arc || Math.PI * 2), col, pos, o); }
  turned(pts, pos, col, o = {}) { return this.put(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), o.seg || 26), col, pos, o); }
  pipe(pts, r, col, o = {}) { return this.put(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p)), !!o.closed), o.n || 24, r, o.seg || 8, !!o.closed), col, [0, 0, 0], o); }
  // cloth that hangs in folds, seen from the front
  drape(w, h, pos, col, o = {}) {
    const g = new T.PlaneGeometry(w, h, 40, 6), p = g.attributes.position, f = o.folds || 5; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = .55 + .45 * (.5 - y / h); p.setZ(i, Math.sin(x / w * Math.PI * 2 * f + (o.ph || 0)) * .045 * k + Math.sin(x * 7 + 1) * .012); }
    g.computeVertexNormals(); return this.put(g, col, pos, o);
  }
  mesh(mat, cast = true, planes = false) {
    const out = new T.Group();
    if (this.p.length) { const g = mergeGeometries(this.p), m = new T.Mesh(planes === 2 ? soften(g) : planes ? facet(g) : g, mat); m.castShadow = cast; m.receiveShadow = true; out.add(m); out.solid = m; }
    if (this.g.length) { const m = new T.Mesh(mergeGeometries(this.g), glowMat()); out.add(m); out.glow = m; }
    return out;
  }
}

// ---- lettering
const shapes = {}, solids = {};
function shape(c) {
  if (shapes[c]) return shapes[c];
  const P = new T.ShapePath(); for (const s of GLYPHS[c].p.split('|')) { const k = s[0], v = s.slice(1).split(' ').map(Number); k === 'M' ? P.moveTo(...v) : k === 'L' ? P.lineTo(...v) : k === 'Q' ? P.quadraticCurveTo(...v) : k === 'C' ? P.bezierCurveTo(...v) : 0; }
  return shapes[c] = P.toShapes();
}
export function letter(c, depth) {
  const id = c + depth; if (solids[id]) return solids[id];
  const g = new T.ExtrudeGeometry(shape(c), { depth, bevelEnabled: true, bevelThickness: Math.min(.02, depth * .3), bevelSize: .008, bevelSegments: 2, curveSegments: 7 }); g.deleteAttribute('uv');
  const n = g.attributes.position.count; g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); return solids[id] = g;
}
// A line of separate letters that can arrive one by one
export function words(str, size, depth, mat, align = 0) {
  const G = new T.Group(); let x = 0; G.letters = [];
  for (const c of str) { const a = GLYPHS[c]; if (a.p) { const m = new T.Mesh(letter(c, depth / size), mat); m.scale.setScalar(size); m.position.x = x; m.castShadow = m.receiveShadow = true; m.x0 = x; G.add(m); G.letters.push(m); } x += (a.a + .028) * size; }
  G.w = x -= .028 * size; for (const m of G.letters) { m.x0 -= x * align; m.position.x = m.x0; }
  G.size = size;
  G.show = (a, b = 0) => { const n = G.letters.length; G.visible = a > 0 && b < 1; if (!G.visible) return; G.letters.forEach((m, i) => { const p = back((a * (n + 5) - i) / 5), q = ss(0, 1, (b * (n + 5) - i) / 5), k = Math.max(.0001, p * (1 - q)); m.visible = k > .001; m.scale.set(size * Math.min(1, k * 1.2), size * k, size); m.position.y = -(1 - p) * size * .25 - q * size * .3; }); };
  return G;
}
// Flat texture drawn once at load: wallpapers, tiles, floorboards
export function paint(w, h, fn, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); fn(x, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
}
export { T };
