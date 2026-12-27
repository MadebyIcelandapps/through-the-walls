// The people: long, real proportions, carved out of flat planes. Heads are cut from a table of cross-sections, like a maquette.
// You say where the hands and feet are; the limbs work out how to get there.
import { T, V, clamp, mix, Build, random, facet } from './kit.js';

const lerp3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Cross-sections: flat fronts and backs, cut corners
const CUT = { body: [[1, 0], [.9, .5], [.52, .93], [0, 1.02], [-.52, .93], [-.9, .5], [-1, 0], [-.88, -.55], [-.45, -.96], [.45, -.96], [.88, -.55]], limb: [[1, .1], [.45, .95], [-.6, .85], [-1, -.1], [-.45, -.95], [.6, -.8]], cloth: [[1, 0], [.86, .52], [.44, .9], [0, 1], [-.44, .9], [-.86, .52], [-1, 0], [-.86, -.52], [-.44, -.9], [0, -1], [.44, -.9], [.86, -.52]] };
// ---- the look of the people. smooth: rounded forms instead of flat panels
export const LOOK = {
  carved: {},
  painted: { smooth: 1, eye: 1.12 },
  tall: { smooth: 1, faceless: 1, head: .76, limb: .66, body: .82, neck: .62, long: .05 },
  puppet: { smooth: 1, head: 1.3, eye: 1.5, limb: .62, body: .76, neck: .5, long: -.012 },
  shadow: { smooth: 1, dark: 1, faceless: 1, limb: .84, body: .92, neck: .8 },
};
export const look = { ...LOOK.shadow };
// A smooth sheet through a coarse one. A: rows × cols points, closed round the columns; k: extra steps between points
function sheet(A, R, C, k, buf = {}) {
  const c2 = C * k, r2 = (R - 1) * k + 1, W = buf.W ||= new Float32Array(R * c2 * 3), O = buf.O ||= new Float32Array(r2 * c2 * 3), wt = buf.wt ||= Array.from({ length: k }, (_, s) => { const u = s / k, u2 = u * u, u3 = u2 * u; return [(-u + 2 * u2 - u3) / 2, (2 - 5 * u2 + 3 * u3) / 2, (u + 4 * u2 - 3 * u3) / 2, (u3 - u2) / 2]; });
  for (let i = 0; i < R; i++) { const o = i * C * 3; for (let j = 0; j < C; j++) { const a = o + (j ? j - 1 : C - 1) * 3, b = o + j * 3, c = o + (j + 1 < C ? j + 1 : 0) * 3, d = o + (j + 2 < C ? j + 2 : j + 2 - C) * 3; for (let s = 0; s < k; s++) { const w = wt[s], q = (i * c2 + j * k + s) * 3; for (let x = 0; x < 3; x++) W[q + x] = w[0] * A[a + x] + w[1] * A[b + x] + w[2] * A[c + x] + w[3] * A[d + x]; } } }
  const n = c2 * 3; for (let i = 0; i < r2; i++) { const b = Math.floor(i / k), w = wt[i % k], p = Math.max(0, b - 1) * n, q = b * n, r = Math.min(R - 1, b + 1) * n, t = Math.min(R - 1, b + 2) * n, o = i * n; for (let x = 0; x < n; x++) O[o + x] = w[0] * W[p + x] + w[1] * W[q + x] + w[2] * W[r + x] + w[3] * W[t + x]; }
  return [O, r2, c2];
}
function sheetNormals(O, R, C, N) { for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { const a = (Math.max(0, i - 1) * C + j) * 3, b = (Math.min(R - 1, i + 1) * C + j) * 3, c = (i * C + (j + C - 1) % C) * 3, d = (i * C + (j + 1) % C) * 3, x = O[b] - O[a], y = O[b + 1] - O[a + 1], z = O[b + 2] - O[a + 2], X = O[d] - O[c], Y = O[d + 1] - O[c + 1], Z = O[d + 2] - O[c + 2], nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, q = (i * C + j) * 3; N[q] = nx / l; N[q + 1] = ny / l; N[q + 2] = nz / l; } return N; }
class Loft {
  constructor(rings, cut, mat, colour, seed = 1, rough = .05) {
    this.c = CUT[cut]; this.k = look.smooth ? 3 : 0; if (this.k) rough *= .15; this.r0 = rings; this.S0 = this.c.length; const k0 = rings; if (this.k) rings = (rings - 1) * this.k + 1; const S = this.S0 * (this.k || 1), Q = (rings - 1) * S, n = Q * 4 + S * 6; this.n = rings; this.S = S; this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); this.at = new Float32Array(this.r0 * this.S0 * 3); const col = new Float32Array(n * 3), ix = [], c = new T.Color(), r = random(seed * 77 + 5);
    this.j = Array.from({ length: this.r0 * this.S0 }, () => 1 + (r() - .5) * 2 * rough);
    for (let i = 0; i < rings - 1; i++) { c.set(colour((i + .5) / (rings - 1))); for (let j = 0; j < S; j++) { const q = (i * S + j) * 4; for (let k = 0; k < 4; k++) col.set([c.r, c.g, c.b], (q + k) * 3); ix.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } }
    for (const e of [0, 1]) { c.set(colour(e)); for (let j = 0; j < S * 3; j++) { const q = Q * 4 + e * S * 3 + j; col.set([c.r, c.g, c.b], q * 3); ix.push(q); } }
    const g = this.g = new T.BufferGeometry(); g.setIndex(ix); g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(this.nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    this.mesh = new T.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  // P: the middle line. rx, rz: half-widths. ref: which way is "sideways". ruf(i, j): optional pleats
  set(P, rx, rz, ref, ruf) {
    let { r0: n, S0: S, c, pos, nor, at, j: J } = this;
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], p = P[i]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const d = ref[0] * tx + ref[1] * ty + ref[2] * tz; let ux = ref[0] - tx * d, uy = ref[1] - ty * d, uz = ref[2] - tz * d; const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m; const vx = uy * tz - uz * ty, vy = uz * tx - ux * tz, vz = ux * ty - uy * tx;
      for (let j = 0; j < S; j++) { const k = J[i * S + j] * (ruf ? 1 + ruf(i, j) : 1), x = c[j][0] * rx[i] * k, z = c[j][1] * rz[i] * k, q = (i * S + j) * 3; at[q] = p[0] + ux * x + vx * z; at[q + 1] = p[1] + uy * x + vy * z; at[q + 2] = p[2] + uz * x + vz * z; }
    }
    let sm = null; if (this.k) { [at, n, S] = sheet(at, n, S, this.k, this.buf ||= {}); sm = sheetNormals(at, n, S, this.N ||= new Float32Array(at.length)); const p0 = P; P = Array.from({ length: n }, (_, i) => p0[Math.round(i / this.k)]); P[0] = p0[0]; P[n - 1] = p0.at(-1); P[1] = p0[1]; P[n - 2] = p0.at(-2); }
    // each panel is flat: one direction for all four corners, square to both diagonals
    const put = (v, q, nx, ny, nz) => { pos[v] = at[q]; pos[v + 1] = at[q + 1]; pos[v + 2] = at[q + 2]; nor[v] = nx; nor[v + 1] = ny; nor[v + 2] = nz; };
    if (sm) { let v = 0; for (let i = 0; i < n - 1; i++) for (let j = 0; j < S; j++) { const a = (i * S + j) * 3, d = (i * S + (j + 1 < S ? j + 1 : 0)) * 3, w = S * 3; for (let c = 0; c < 4; c++) { const q = c === 0 ? a : c === 1 ? a + w : c === 2 ? d : d + w; pos[v] = at[q]; nor[v++] = sm[q]; pos[v] = at[q + 1]; nor[v++] = sm[q + 1]; pos[v] = at[q + 2]; nor[v++] = sm[q + 2]; } } } else
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < S; j++) { const a = (i * S + j) * 3, b = a + S * 3, d = (i * S + (j + 1) % S) * 3, f = d + S * 3, x = at[f] - at[a], y = at[f + 1] - at[a + 1], z = at[f + 2] - at[a + 2], X = at[d] - at[b], Y = at[d + 1] - at[b + 1], Z = at[d + 2] - at[b + 2]; let nx = y * Z - z * Y, ny = z * X - x * Z, nz = x * Y - y * X; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const v = (i * S + j) * 12; put(v, a, nx, ny, nz); put(v + 3, b, nx, ny, nz); put(v + 6, d, nx, ny, nz); put(v + 9, f, nx, ny, nz); }
    for (const e of [0, 1]) { const i = e ? n - 1 : 0, a = P[e ? n - 2 : 1], p = P[i], l = dist(a, p) || 1, N = [(p[0] - a[0]) / l, (p[1] - a[1]) / l, (p[2] - a[2]) / l]; for (let j = 0; j < S; j++) { const v = ((n - 1) * S * 4 + (e * S + j) * 3) * 3, q = (i * S + j) * 3, r = (i * S + (j + 1) % S) * 3; pos[v] = p[0]; pos[v + 1] = p[1]; pos[v + 2] = p[2]; nor[v] = N[0]; nor[v + 1] = N[1]; nor[v + 2] = N[2]; put(v + 3, e ? r : q, ...N); put(v + 6, e ? q : r, ...N); } }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}
function joint(s, e, A, B, pole) {
  let d = dist(s, e) || .001; const L = (A + B) * .998; if (d > L) { e = lerp3(s, e, L / d); d = L; }
  const x = [(e[0] - s[0]) / d, (e[1] - s[1]) / d, (e[2] - s[2]) / d], a = clamp((A * A - B * B + d * d) / (2 * d), -A, A), h = Math.sqrt(Math.max(0, A * A - a * a)), k = pole[0] * x[0] + pole[1] * x[1] + pole[2] * x[2], p = [pole[0] - x[0] * k, pole[1] - x[1] * k, pole[2] - x[2] * k], m = Math.hypot(...p) || 1;
  return [[s[0] + x[0] * a + p[0] / m * h, s[1] + x[1] * a + p[1] / m * h, s[2] + x[2] * a + p[2] / m * h], e];
}
function limb(s, j, e, us, soft = .07) { const at = u => u < .5 ? lerp3(s, j, clamp(u * 2)) : lerp3(j, e, clamp(u * 2 - 1)); return us.map(u => { const w = Math.min(soft, u, 1 - u), a = at(u - w), b = at(u + w), c = at(u); return [(a[0] + b[0] + c[0] * 2) / 4, (a[1] + b[1] + c[1] * 2) / 4, (a[2] + b[2] + c[2] * 2) / 4]; }); }

// ---- the head. Each row: height, then points from the middle of the face round to the back of the skull [x, z], in centimetres
const SKULL = [
  [11.9, [0, 1.5], [1.6, .9], [2.6, -.2], [3.2, -1.8], [2.2, -3.8], [0, -4.6]],
  [10.4, [0, 5.2], [2.6, 4.7], [4.3, 2.8], [5.5, -1], [4.2, -5.9], [0, -7.6]],
  [7.6, [0, 8.3], [2.9, 7.7], [5.1, 5.3], [6.9, -.2], [5.4, -7.2], [0, -9.4]],
  [4.6, [0, 9.2], [2.7, 8.8], [5.4, 6.4], [7.2, .4], [5.8, -7.7], [0, -10]],
  [3.5, [0, 9.3], [2.6, 8.9], [5.7, 6.3], [7.2, .6], [5.8, -7.7], [0, -10]],
  [2.2, [0, 8.5], [1.7, 7.3], [5.3, 5.9], [7.1, .7], [5.7, -7.6], [0, -9.8]],
  [.7, [0, 9.4], [1.3, 7.6], [5.3, 6.3], [7, .7], [5.5, -7.3], [0, -9.4]],
  [-1.1, [0, 10.7], [1.6, 8.3], [5, 6.6], [6.8, .5], [5.2, -6.8], [0, -8.7]],
  [-2.1, [0, 11], [1.8, 8.6], [4.6, 6.6], [6.5, .3], [4.9, -6.2], [0, -7.9]],
  [-3, [0, 8.9], [1.6, 8.3], [4.2, 6.3], [6.3, .1], [4.6, -5.7], [0, -7.1]],
  [-4.3, [0, 9.4], [1.9, 8.3], [3.8, 6], [6, -.2], [4.3, -5.1], [0, -6.4]],
  [-5, [0, 8.8], [2.3, 7.7], [3.7, 5.8], [5.8, -.4], [4.1, -4.8], [0, -6]],
  [-5.9, [0, 9.1], [1.8, 8], [3.5, 5.6], [5.5, -.7], [3.9, -4.6], [0, -5.8]],
  [-7.1, [0, 8.1], [1.7, 7.5], [3.2, 5.3], [5, -1.1], [3.7, -4.4], [0, -5.6]],
  [-8.8, [0, 8.8], [1.7, 8.1], [2.9, 5.2], [4.3, -1.5], [3.5, -4.2], [0, -5.5]],
  [-10.3, [0, 7.5], [1.4, 6.9], [2.4, 4.2], [3.4, -1.8], [3.2, -4], [0, -5.4]],
];
// The women and Nell: same bones, gentler carving. A small straight nose, no ledge under the brow or across the cheek, a jaw that narrows to a light chin
const SOFT = [
  [11.9, [0, 1.5], [1.6, .9], [2.6, -.2], [3.2, -1.8], [2.2, -3.8], [0, -4.6]],
  [10.4, [0, 5.1], [2.6, 4.7], [4.3, 2.8], [5.5, -1], [4.2, -5.9], [0, -7.6]],
  [7.6, [0, 8.2], [2.9, 7.9], [5.2, 5.4], [6.9, -.2], [5.4, -7.2], [0, -9.4]],
  [4.6, [0, 8.8], [2.7, 8.5], [5.4, 6.2], [7.1, .4], [5.8, -7.7], [0, -10]],
  [3.5, [0, 8.7], [2.3, 8.3], [5.5, 6.1], [7.1, .6], [5.8, -7.7], [0, -10]],
  [2.2, [0, 8.6], [1.5, 7.9], [5.4, 6], [7, .7], [5.7, -7.6], [0, -9.8]],
  [.7, [0, 9.1], [1.1, 7.9], [5.4, 6.05], [6.9, .7], [5.5, -7.3], [0, -9.4]],
  [-1.1, [0, 9.8], [1.05, 8.2], [5.2, 6.05], [6.65, .5], [5.2, -6.8], [0, -8.7]],
  [-2.1, [0, 10.1], [1.3, 8.35], [4.95, 6], [6.45, .3], [4.9, -6.2], [0, -7.9]],
  [-3, [0, 8.95], [1.55, 8.4], [4.75, 5.95], [6.25, .15], [4.6, -5.7], [0, -7.1]],
  [-4.3, [0, 8.95], [1.85, 8.4], [4.35, 5.85], [5.95, -.05], [4.4, -5.2], [0, -6.4]],
  [-5, [0, 8.95], [1.95, 8.35], [4.1, 5.8], [5.7, -.2], [4.2, -4.9], [0, -6]],
  [-5.9, [0, 8.9], [1.9, 8.2], [3.7, 5.65], [5.35, -.45], [4, -4.7], [0, -5.8]],
  [-7.1, [0, 8.6], [1.7, 7.95], [3.1, 5.4], [4.75, -.85], [3.8, -4.5], [0, -5.6]],
  [-8.4, [0, 8.3], [1.3, 7.6], [2.3, 5], [3.9, -1.3], [3.4, -4.3], [0, -5.5]],
  [-9.5, [0, 6.9], [.9, 6.2], [1.6, 3.8], [2.9, -1.8], [2.9, -4], [0, -5.4]],
];
function skull(o) {
  const f = { ...o.face }; if (o.soft) f.nose = (f.nose || 0) * .45; return (o.soft ? SOFT : SKULL).map(([y, ...p], i) => [y * (f.long || 1), ...p.map(([x, z], k) => { let X = x * (f.wide || 1), Z = z; if (i > 9) X *= mix(1, f.jaw || 1, k > 0 ? 1 : 0); if (k === 0 && i >= 6 && i <= 8) Z += (f.nose || 0) * (i - 5) * .33; if (k === 2 && i >= 5 && i <= 8) { X += (f.cheek || 0) * .5; Z += (f.cheek || 0) * .4; } if (k === 1 && i >= 6 && i <= 8) X *= f.broad || 1; if (i >= 10 && i <= 12 && k < 2) Z += (f.lips || 0) * .5; if (i >= 13 && k < 2) Z += (f.chin || 0); return [X, Z]; })]);
}
const ringOf = ([, ...p]) => [...p, ...p.slice(1, 5).reverse().map(([x, z]) => [-x, z])]; // ten points all the way round
function headGeo(o) {
  const R = skull(o), pos = [], col = [], c = new T.Color(), skin = new T.Color(o.skin), lip = new T.Color(o.lip || o.skin).multiplyScalar(o.lip ? 1 : .72), tri = (a, b, d, k) => { pos.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b); };
  const rings = R.map(r => ringOf(r).map(([x, z]) => [x / 100, r[0] / 100, z / 100]));
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < 10; j++) { const a = rings[i][j], b = rings[i][(j + 1) % 10], d = rings[i + 1][j], e = rings[i + 1][(j + 1) % 10], mouth = !o.soft && i >= 9 && i <= 11 && (j === 0 || j === 9), k = mouth ? lip : skin; if (j >= 5) { tri(a, d, b, k); tri(b, d, e, k); } else { tri(a, d, e, k); tri(a, e, b, k); } }
  if (look.smooth) { pos.length = col.length = 0; const [O, r2, c2] = sheet(Float32Array.from(rings.flat(2)), rings.length, 10, 5), N = sheetNormals(O, r2, c2, new Float32Array(O.length)), nor = [], v = q => { pos.push(O[q], O[q + 1], O[q + 2]); nor.push(N[q], N[q + 1], N[q + 2]); col.push(skin.r, skin.g, skin.b); }, cap = (p, a, b, y) => { pos.push(...p); nor.push(0, y, 0); col.push(skin.r, skin.g, skin.b); v(a); v(b); }; if (N[2] < 0 || N[(3 * c2) * 3 + 2] < 0) for (let i = 0; i < N.length; i++) N[i] *= -1; for (let i = 0; i < r2 - 1; i++) for (let j = 0; j < c2; j++) { const a = (i * c2 + j) * 3, b = (i * c2 + (j + 1) % c2) * 3, d = a + c2 * 3, e = b + c2 * 3; v(a); v(d); v(b); v(b); v(d); v(e); } for (let j = 0; j < c2; j++) { const a = j * 3, b = (j + 1) % c2 * 3, z = (r2 - 1) * c2 * 3; cap([0, R[0][0] / 100 + .006, -.014], a, b, 1); cap([0, R.at(-1)[0] / 100, 0], z + b, z + a, -1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return [g, R]; }
  const top = [0, R[0][0] / 100 + .004, -.012], bot = [0, R.at(-1)[0] / 100, 0]; for (let j = 0; j < 10; j++) { tri(top, rings[0][j], rings[0][(j + 1) % 10], skin); tri(bot, rings.at(-1)[(j + 1) % 10], rings.at(-1)[j], skin); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return [facet(g), R];
}
// How far out the skull is in a given direction at a given height
function reach(R, y, a) { y = clamp(y, R.at(-1)[0], R[0][0]); let i = 0; while (i < R.length - 2 && y < R[i + 1][0]) i++; const k = (R[i][0] - y) / (R[i][0] - R[i + 1][0]), at = r => { const P = r.slice(1).map(([x, z]) => [Math.atan2(x, z), Math.hypot(x, z)]); a = Math.abs(a); let q = 0; while (q < P.length - 2 && a > P[q + 1][0]) q++; const u = clamp((a - P[q][0]) / ((P[q + 1][0] || Math.PI) - P[q][0])); return mix(P[q][1], P[q + 1][1], u); }; return mix(at(R[i]), at(R[i + 1]), k); }
// Hair is cut from the same skull: a shell that stops at a hairline, chipped into planes
function shell(b, R, col, { line, off = .9, rough = .5, cols = 18, rows = 6, seed = 4, flare = 0, lift = 0, from = 0 }) {
  if (look.smooth) { rough *= .22; cols = Math.max(cols, 34); off += .15; }
  const Tp = 13.2 + lift, up = from ? 0 : 2, skip = a => Math.abs(a) * 180 / Math.PI < from;
  const r = random(seed), G = []; for (let j = 0; j < cols; j++) { const a = (j / cols) * Math.PI * 2 - Math.PI, low = line(Math.abs(a) * 180 / Math.PI), c = []; for (let i = -up; i <= rows; i++) { const u = Math.max(0, i / rows), y = i < 0 ? [Tp - 1.5, Tp - .5][-1 - i] : mix(from ? 6.5 : 10.4, low, u ** .95), q = reach(R, Math.min(y, 10.6), a) * (y > 10.6 ? Math.sqrt(clamp((Tp - y) / (Tp - 10.3))) : 1) + off + flare * u * u + (r() - .5) * rough * 2; c.push([Math.sin(a) * q / 100, (y + (r() - .5) * rough) / 100, Math.cos(a) * q / 100]); } G.push(c); }
  const pos = [], tops = [], t = (a, d, e) => pos.push(...a, ...d, ...e), top = [0, Tp / 100 + .001, -.014]; rows += up;
  for (let j = 0; j < cols; j++) { const A = G[j], B = G[(j + 1) % cols]; if (from && (skip(j / cols * Math.PI * 2 - Math.PI) || skip((j + 1) / cols * Math.PI * 2 - Math.PI))) continue; if (!from) tops.push(...top, ...A[0], ...B[0]); for (let i = 0; i < rows; i++) { t(A[i], A[i + 1], B[i]); t(B[i], A[i + 1], B[i + 1]); } const ia = A[rows].map((v, k) => k === 1 ? v + .004 : v * .84), ib = B[rows].map((v, k) => k === 1 ? v + .004 : v * .84); t(A[rows], ia, B[rows]); t(B[rows], ia, ib); } pos.push(...tops);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.put(g, col, [0, 0, 0], { jit: 0 });
}
// A knitted hat, pulled down snug: a crown that follows the skull and a cuff folded up round it. Every row runs right round, so there is no loose edge
function beanie(b, R, col, seed = 12) {
  const cols = 20, r = random(seed), wob = Array.from({ length: cols }, () => (r() - .5) * .35), T0 = 14.7, line = a => mix(5.2, -1.2, clamp((a - 25) / 130) ** .9), at = (a, y, off) => { const q = reach(R, Math.min(y, 10.6), a) * (y > 10.6 ? Math.sqrt(clamp((T0 - y) / (T0 - 10.6))) : 1) + off + (look.smooth ? .45 : 0); return [Math.sin(a) * q / 100, y / 100, (Math.cos(a) * q - (y > 6 ? (y - 6) * .12 : 0)) / 100]; };
  const strip = (rows, c, cap) => { const pos = [], tops = [], G = Array.from({ length: cols }, (_, j) => rows(j / cols * Math.PI * 2 - Math.PI, wob[j])); for (let j = 0; j < cols; j++) { const A = G[j], B = G[(j + 1) % cols]; for (let i = 0; i < A.length - 1; i++) pos.push(...A[i], ...A[i + 1], ...B[i], ...B[i], ...A[i + 1], ...B[i + 1]); if (cap) tops.push(0, T0 / 100, -.0105, ...A[0], ...B[0]); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...pos, ...tops], 3)); g.computeVertexNormals(); b.put(g, c, [0, 0, 0], { jit: 0 }); };
  strip((a, w) => { const l = line(Math.abs(a) * 180 / Math.PI) + 2; return [14.2, 13, 11.2, 8.6].map(y => at(a, Math.max(y, l + .4), 1.15 + w)).concat([at(a, l, 1.05)]); }, col, 1);
  strip((a, w) => { const l = line(Math.abs(a) * 180 / Math.PI); return [at(a, l + 3.7, .8), at(a, l + 3.5, 1.75 + w * .3), at(a, l + .3, 1.9 + w * .3), at(a, l, 1.4), at(a, l + .5, -.3)]; }, new T.Color(col).multiplyScalar(.78));
}
// One blade of hair: root, a bend, a tip
function blade(b, col, a, m, e, w, th = .35) { const P = [a, m, e], W = [w, w * .85, .06], pos = [], t = (x, y, z) => pos.push(...x, ...y, ...z), at = (i, s, f) => [(P[i][0] + s * W[i]) / 100, P[i][1] / 100, (P[i][2] + f * (i === 2 ? .05 : th)) / 100]; for (let i = 0; i < 2; i++) { const q = [[-1, 0], [0, 1], [1, 0], [0, -1]]; for (let j = 0; j < 4; j++) { const [s, f] = q[j], [u, v] = q[(j + 1) % 4]; t(at(i, s, f), at(i + 1, s, f), at(i, u, v)); t(at(i, u, v), at(i + 1, s, f), at(i + 1, u, v)); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.put(g, col, [0, 0, 0], { jit: .12 }); }
function beard(b, R, col, { len = 2, off = 1.3, seed = 6 }) { const r = random(seed), cols = 12, rows = 4, G = [], pos = [], t = (a, d, e) => pos.push(...a, ...d, ...e); for (let j = 0; j <= cols; j++) { const a = (j / cols * 2 - 1) * 1.5, d = Math.abs(a) * 57.3, y0 = d < 16 ? -6.5 : d < 32 ? mix(-6.5, -3.6, (d - 16) / 16) : mix(-3.6, 1.5, (d - 32) / 54), y1 = -10.6 - len * Math.cos(a * .95) ** 2 * (1 + (r() - .5) * .35), c = []; for (let i = 0; i <= rows; i++) { const u = i / rows, y = mix(y0, Math.min(y1, y0 - 1.5), u), q = reach(R, Math.max(y, -9.6), a) * (y < -9.6 ? 1 - clamp((-9.6 - y) / (len * 2.2 + 1)) * .7 : 1) + off * Math.sin(Math.min(1, u * 1.6 + .12) * 1.6) + (r() - .5) * .7; c.push([Math.sin(a) * q / 100, y / 100, Math.cos(a) * q / 100]); } G.push(c); }
  for (let j = 0; j < cols; j++) for (let i = 0; i < rows; i++) { t(G[j][i], G[j][i + 1], G[j + 1][i]); t(G[j + 1][i], G[j][i + 1], G[j + 1][i + 1]); } for (let j = 0; j < cols; j++) t(G[j][rows], [0, G[6][rows][1] * .92, .03], G[j + 1][rows]); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); b.put(g, col, [0, 0, 0], { jit: 0 }); }
const tash = (b, c, w = 1, y = -.036, z = .094) => { for (const s of [-1, 1]) b.slab([[0, .006], [s * .02 * w, .002], [s * .042 * w, -.02], [s * .02 * w, -.014], [0, -.008]].sort(() => 0), .012, [0, y, z], c, { rot: [0, s * .42, 0] }); };
const braid = (b, c, s, tie) => { let y = -1.5; for (let i = 0; i < 5; i++) { b.rock(.026 - i * .0022, [1, .9, .9], [s * (.083 + i * .003), y / 100, -.012 + i * .004], c, { d: 0, seed: i + 3, rough: .3, rot: [0, i * .8, s * .3] }); y -= 3.1; } b.box(.026, .012, .026, [s * .097, y / 100 + .012, .008], tie); blade(b, c, [s * 9.7, y + .8, .8], [s * 10.6, y - 2, 1], [s * 10, y - 5.4, 1.3], 1.3, .8); };
const HAIR = {
  plaits(b, R, c) { shell(b, R, c, { line: a => a < 36 ? 5.4 + (a % 13) * .12 : a < 70 ? mix(5.4, 1, (a - 36) / 34) : mix(1, -5.5, (a - 70) / 110), off: 1.1, rough: .4, cols: 20 }); braid(b, c, 1, '#ffb02e'); braid(b, c, -1, '#ffb02e'); },
  bob(b, R, c) { shell(b, R, c, { line: a => a < 38 ? 5 : a < 56 ? mix(5, -5.6, (a - 38) / 18) : -6.8, off: 1.1, rough: .16, cols: 20, rows: 7, flare: 1.5 }); },
  beanie(b, R, c, o, hat) { shell(b, R, c, { line: a => a < 55 ? 8 : a < 95 ? mix(8, -3, (a - 55) / 40) : mix(-3, -5.5, (a - 95) / 85), off: .4, rough: .12 }); beanie(hat, R, o.hat); beard(b, R, c, { len: 2.4, off: 1.5 }); tash(b, c, 1); },
  afro(b, R, c) { shell(b, R, c, { line: a => a < 42 ? 8 : a < 84 ? mix(8, 0, (a - 42) / 42) : mix(0, -6, (a - 84) / 96), off: .7, rough: .5 }); b.rock(.158, [1.08, .98, .98], [0, .098, -.066], c, { d: 2, rough: .17, seed: 21 }); },
  sage(b, R, c) { shell(b, R, c, { line: a => mix(-3, -7, clamp((a - 70) / 110)), off: 1.7, rough: .7, from: 66, cols: 24, rows: 5, seed: 31 }); beard(b, R, c, { len: 9.5, off: 2, seed: 15 }); tash(b, c, 1.35); },
  scarf(b, R, c) { shell(b, R, c, { line: a => a < 48 ? 8.6 : a < 86 ? mix(8.6, 0, (a - 48) / 38) : mix(0, -7.5, (a - 86) / 94), off: 1.2, rough: .5, cols: 16 }); b.rock(.03, [1, .8, .8], [0, -.055, -.1], c, { d: 0 }); blade(b, c, [1, -6, -10], [3, -11, -12.5], [4.4, -18, -11.5], 2.2, .6); blade(b, c, [-1, -6, -10], [-2.6, -10, -12.5], [-2.2, -16, -12], 2, .6); },
  knot(b, R, c) { shell(b, R, c, { line: a => a < 28 ? 8.2 : a < 62 ? mix(8.2, 4, (a - 28) / 34) : a < 90 ? mix(4, -.5, (a - 62) / 28) : mix(-.5, -6.5, (a - 90) / 90), off: .8, rough: .45 }); b.rock(.052, [1, .86, .95], [0, .012, -.142], c, { seed: 9, rough: .34 }); blade(b, c, [6.1, 6.4, 3.9], [7.5, 1, 2.6], [6.9, -6.4, 2.4], .75); blade(b, c, [-6.1, 6.4, 3.9], [-7.5, 1.4, 2.6], [-6.9, -4.6, 2.4], .75); blade(b, c, [1.5, -1, -15.6], [2.6, -5, -15.5], [2, -10.5, -13.5], .7); },
  curls(b, R, c) { shell(b, R, c, { line: a => a < 40 ? 8 : a < 80 ? mix(8, 1.5, (a - 40) / 40) : mix(1.5, -5, (a - 80) / 100), off: 1.9, rough: .75, cols: 22, rows: 7, seed: 8 }); b.rock(.07, [1.05, .8, .9], [0, .085, -.075], c, { seed: 5, rough: .35 }); },
  crop(b, R, c) { shell(b, R, c, { line: a => a < 45 ? 8.6 : a < 78 ? mix(8.6, 1, (a - 45) / 33) : mix(1, -5, (a - 78) / 102), off: .55, rough: .12, cols: 20 }); },
};
export class Figure {
  constructor(o, mat, seed = 1) {
    o = { ...o, neck: (o.neck || 1) * (look.neck || 1), w: (o.w || 1) * (look.body || 1), skull: (o.skull || 1) * (look.head || 1) }; const LB = look.limb || 1; this.lb = LB; this.o = o; const G = this.g = new T.Group(), h = this.h = o.h || 1, add = m => (G.add(m), m); this.w = o.w || 1; const skin = o.skin, sl = o.sleeve ?? .93;
    this.torso = add2(add, new Loft(11, 'body', mat, k => k > .96 ? skin : k > .9 && o.collar ? o.collar : k < .16 && !o.skirt ? o.legs : o.top, seed, .035));
    this.arm = [0, 1].map(k => add2(add, new Loft(12, 'limb', mat, u => u > sl ? skin : u > sl - .07 && o.cuff ? o.cuff : o.top, seed + k + 1, .06)));
    this.leg = [0, 1].map(k => add2(add, new Loft(10, 'limb', mat, u => u > (o.bare ?? 2) ? skin : o.legs, seed + k + 3, .035)));
    if (o.skirt) this.skirt = add2(add, new Loft(8, 'cloth', mat, () => o.skirt.c, seed + 6, .02));
    this.neck = add2(add, new Loft(4, 'limb', mat, () => skin, seed, 0));
    const mat0 = mat; if (look.dark && !o.lit && mat.userData.hands) mat = mat.userData.hands;
    // hands: a wedge for the palm, fingers in two straight bones
    this.hand = [1, -1].map((s, k) => { const H = add(new T.Group()), b = new Build(); b.taper(.05, .022, .074, .02, .082, [0, 0, .041], skin, { rot: [Math.PI / 2, 0, 0], jit: 0 }); H.add(b.mesh(mat, true, look.smooth ? 2 : true)); H.f = []; for (let i = 0; i < 4; i++) { const F = new T.Group(), L = [.036, .042, .039, .031][i], q = new Build(); q.taper(.0165, .015, .0145, .013, L, [0, 0, L / 2], skin, { rot: [Math.PI / 2, 0, 0], jit: 0 }); F.add(q.mesh(mat, true, look.smooth ? 2 : true)); F.position.set(s * (-.0275 + i * .0183), 0, .08 - Math.abs(i - 1.3) * .003); const t = new T.Group(), z = new Build(); z.taper(.0145, .013, .0085, .008, L * 1.05, [0, 0, L * .52], skin, { rot: [Math.PI / 2, 0, 0], jit: 0 }); t.add(z.mesh(mat, true, look.smooth ? 2 : true)); t.position.z = L; F.add(t); F.t = t; H.add(F); H.f.push(F); } const th = new Build(); th.taper(.022, .018, .014, .012, .044, [0, 0, .022], skin, { rot: [Math.PI / 2, 0, 0], jit: 0 }); th.taper(.014, .012, .009, .008, .03, [0, -.004, .056], skin, { rot: [Math.PI / 2 + .3, 0, 0], jit: 0 }); const tm = th.mesh(mat, true, look.smooth ? 2 : true); tm.position.set(-s * .03, -.004, .012); tm.rotation.y = -s * .62; H.add(tm); return H; });
    mat = mat0; this.foot = [0, 1].map(() => { const b = new Build(), sh = o.heel || 0; b.slab([[-.07, sh], [-.078, .085], [-.02, .1], [.045, .075], [.15, .034], [.19, .024], [.192, 0], [.09, 0], [-.01, sh * .8]], .078, [0, 0, 0], o.shoe, { rot: [0, -Math.PI / 2, 0], jit: 0 }); if (sh) b.taper(.02, .02, .05, .05, sh, [0, sh / 2, -.055], o.shoe); return add(b.mesh(o.heel && mat.userData.lit || mat, true, look.smooth ? 2 : true)); });
    const H = this.head = add(new T.Group()), b = new Build(), [hg, R] = headGeo(o); { const m = new T.Mesh(hg, mat); m.castShadow = m.receiveShadow = true; H.add(m); }
    for (const s of [-1, 1]) b.slab([[-.012, -.03], [.006, -.026], [.018, .012], [.012, .03], [-.008, .03], [-.016, .008]], .008, [s * (R[6][4][0] / 100 + .003), .004, -.008], skin, { rot: [0, s * 1.25 + Math.PI / 2 * 0, 0], jit: 0 });
    if (o.soft && (!look.faceless || o.lit)) { const L = o.face?.long || 1, W = .0172 * (1 + ((o.face?.broad || 1) - 1) * .35), fl = 1 + (o.face?.lips || 0) * .22, up_ = o.smile ?? .0014, pt = ([x, y]) => [x * W, -.0502 * L + y * fl + up_ * x * x, R[11][1][1] / 100 + .0022 - Math.abs(x) * W * .42], up = [[-1, 0], [-.42, .0046], [0, .003], [.42, .0046], [1, 0]], lo = [[-1, 0], [-.46, -.0062], [0, -.0072], [.46, -.0062], [1, 0]], mid = [[-1, 0], [-.42, -.0004], [0, -.0012], [.42, -.0004], [1, 0]], lips = (A, B, c) => { const q = []; for (let i = 0; i < 4; i++) q.push(...pt(A[i]), ...pt(B[i]), ...pt(A[i + 1]), ...pt(A[i + 1]), ...pt(B[i]), ...pt(B[i + 1])); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(q, 3)); g.computeVertexNormals(); b.put(g, c, [0, 0, 0], { jit: 0 }); }, c = new T.Color(o.lip || o.skin); lips(up, mid, c.clone().multiplyScalar(.8)); lips(mid, lo, c); }
    const lit = !o.lit && mat.userData.lit || mat, hat = new Build(); HAIR[o.hair[0]](b, R, o.hair[1], o, hat); H.add(b.mesh(mat, true, look.smooth ? 2 : true)); if (hat.p.length) H.add(hat.mesh(lit, true, look.smooth ? 2 : true));
    // eyes: an almond, an iris, a lid that comes down over them, a line of lash
    const flat = c => new T.MeshStandardMaterial({ color: c, roughness: 1, side: T.DoubleSide }), alm = (w, t, u) => new T.ShapeGeometry(new T.Shape([[-w, -.001], [-w * .45, t], [w * .3, t * 1.05], [w, .0015], [w * .4, -u], [-w * .5, -u]].map(p => new T.Vector2(...p))));
    const glint = new T.MeshBasicMaterial({ color: '#fff4e0' }), white = flat(o.soft ? '#efe4d6' : '#d8c9b8'), dark = flat(o.eye || '#1d1216'), lash = flat('#160d12');
    this.eye = [1, -1].map(s => { const e = new T.Group(), a = new T.Mesh(alm(.0158, .0062, .0052), white), i = new T.Mesh(new T.CircleGeometry(o.soft ? .0068 : .0062, o.soft ? 12 : 8), dark), l = new T.Mesh(new T.ShapeGeometry(new T.Shape([[-.0168, -.002], [-.008, .0068], [.005, .0074], [.019, .0036], [.0225, .0052], [.018, .001], [.005, .0046], [-.008, .0042]].map(p => new T.Vector2(...p)))), lash); i.position.z = .0008; l.position.z = .0016; e.add(a, i, l); if (o.soft) { const k = new T.Mesh(new T.CircleGeometry(.0017, 6), glint); k.position.set(.0024 * s + .0004, .0026, .0004); i.add(k); } e.a = a; e.i = i; e.l = l; e.position.set(s * (o.soft ? .0338 : .0345), o.soft ? .0205 : .0235, .074); e.rotation.y = s * (o.soft ? .46 : .4); e.rotation.z = o.soft ? s * .06 : 0; e.scale.set(s * (o.soft ? 1.24 : 1.14), o.soft ? 1.5 : 1.2, 1); H.add(e); return e; });
    const bm = flat(o.brow || o.hair[1]); this.brow = [1, -1].map(s => { const e = new T.Mesh(new T.ShapeGeometry(new T.Shape((o.soft ? [[-.0145, -.0012], [-.0135, .0024], [.005, .0062], [.021, .0012], [.005, .0034]] : [[-.016, -.002], [-.015, .0035], [.004, .0062], [.021, .0005], [.004, .0022]]).map(p => new T.Vector2(...p)))), bm); e.position.set(s * .036, .043, o.soft ? .0815 : .0835); e.rotation.y = s * .42; e.scale.x = s; H.add(e); return e; });
    this.maw = new T.Mesh(new T.ShapeGeometry(new T.Shape([[-.019, 0], [-.006, .004], [.006, .004], [.019, 0], [.007, -.006], [-.007, -.006]].map(p => new T.Vector2(...p)))), flat('#2a0d12')); this.maw.position.set(0, -.0502 * (o.face?.long || 1), .0925 + (o.face?.lips || 0) * .005); if (o.soft) this.maw.geometry.scale(.78, .9, 1); H.add(this.maw);
    if (o.extra) { const x = new Build(); o.extra(x, R); H.add(x.mesh(o.bright ? lit : mat, true, look.smooth ? 2 : true)); }
    if (look.eye) this.eye.forEach(e => e.scale.multiplyScalar(look.eye)); this.bare = look.faceless && !o.lit; if (this.bare) for (const e of [...this.eye, ...this.brow, this.maw]) e.traverse(m => { m.layers?.set(5); });
    this.pose({});
  }
  // From across the street nobody can see fingers or eyelids, so they are not drawn
  detail(on) { for (const H of this.hand) for (const F of H.f) F.visible = on; for (const e of [...this.eye, ...this.brow, this.maw]) e.visible = on; }
  pose(p) {
    if (this.g.userData.skip) { this.g.position.set(...(p.at || [0, 0, 0])); this.g.rotation.y = p.yaw || 0; return; }
    const h = this.h, w = this.w, o = this.o, br = p.breath || 0, hip = p.hip || [0, .905 * h, 0], ln = p.lean || 0, rl = p.roll || 0, tw = p.twist || 0, bend = p.bend || 0; this.g.position.set(...(p.at || [0, 0, 0])); this.g.rotation.y = p.yaw || 0;
    const dir = (l, r) => [-Math.sin(r), Math.cos(l) * Math.cos(r), Math.sin(l)], d1 = dir(ln - bend * .5, rl * .4), d2 = dir(ln + bend * .5, rl), TL = .5 * h, mid = hip.map((v, i) => v + d1[i] * TL * .46), ch = mid.map((v, i) => v + d2[i] * TL * .54), sd = [Math.cos(tw) * Math.cos(rl), Math.sin(rl), -Math.sin(tw)], fw = [Math.sin(tw), 0, Math.cos(tw)];
    const lx = o.fem ? [.142, .165, .158, .122, .112, .12, .14, .152, .158, .118, .05] : [.142, .152, .148, .138, .136, .146, .16, .174, .178, .125, .056], lz = o.fem ? [.09, .108, .1, .08, .076, .084, .104, .104, .09, .064, .045] : [.095, .106, .102, .096, .096, .102, .11, .11, .1, .072, .05], us = [-.12, 0, .13, .28, .42, .55, .68, .8, .92, 1, 1.045], ease = o.loose || 0, P = [], X = [], Z = [];
    us.forEach((u, i) => { const q = u < .46 ? lerp3(hip, mid, u / .46) : lerp3(mid, ch, (u - .46) / .54), b = 1 + ease * (i > 0 && i < 8 ? 1 : .2); P.push(q); X.push(lx[i] * h * (i < 10 ? w : 1) * b); Z.push(lz[i] * h * b * (1 + (i > 5 && i < 9 ? br * .03 : 0)) * (i > 0 && i < 6 && o.belly ? 1 + o.belly : 1)); }); this.torso.set(P, X, Z, sd);
    [1, -1].forEach((s, k) => { const S = [ch[0] + sd[0] * s * .176 * h * w - d2[0] * .045 * h, ch[1] + sd[1] * s * .176 * h - .056 * h + (p.shrug || 0), ch[2] + sd[2] * s * .176 * h - d2[2] * .045 * h], t = (k ? p.rh : p.lh) || [s * .25 * h * w, hip[1] - .06, .06], [J, e] = joint(S, t, .29 * h, .262 * h, (k ? p.rp : p.lp) || [s * .45, -.5, -.75]), a = [.052, .056, .057, .055, .053, .054, .052, .049, .046, .043, .034, .025].map((v, i) => v * h * (1 + (i > 2 && i < 10 ? ease * 1.1 : ease * .4)) * (o.arms || 1) * this.lb), L = limb(S, J, e, [0, .05, .14, .27, .4, .5, .6, .7, .8, .885, .94, 1]); L[0] = [S[0] - sd[0] * s * .075 * h, S[1] - sd[1] * s * .075 * h + .004, S[2] - sd[2] * s * .075 * h]; L[1] = lerp3(L[1], [S[0], S[1] + .006 * h, S[2]], .6); this.arm[k].set(L, a, a.map(v => v * .92), fw);
      const H = this.hand[k]; H.gap = dist(t, e); const f = (k ? p.rf : p.lf) || [e[0] - J[0], e[1] - J[1], e[2] - J[2]], n = (k ? p.rn : p.ln) || [-s, -.2, -.1]; H.position.set(...e); aim(H, f, n); const c = (k ? p.rc : p.lc) ?? .35, sp = (k ? p.rs : p.ls) || 0; H.f.forEach((F, i) => { const x = Array.isArray(c) ? c[i] : c * (1 + i * .12); F.rotation.set(x, s * (i - 1.5) * (.05 + sp * .14), 0); F.t.rotation.x = x * 1.15; }); });
    [1, -1].forEach((s, k) => { const S = [hip[0] + sd[0] * s * .082 * h, hip[1] - .02, hip[2] + sd[2] * s * .082 * h], F = (k ? p.rfoot : p.lfoot) || [s * .1 * h, 0, 0], fp = (k ? p.rtoe : p.ltoe) || 0, hl = (o.heel || 0), A = [F[0], F[1] + .085 + hl, F[2] - .015], [J, e] = joint(S, A, .43 * h, .425 * h, (k ? p.rk : p.lk) || [s * .1, 0, 1]), a = [.084, .083, .076, .066, .058, .056, .057, .054, .046, .04].map(v => v * h * (1 + (o.wideLeg || 0)) * this.lb); (this.J = this.J || [])[k] = J; this.leg[k].set(limb(S, J, e, [0, .1, .22, .36, .46, .54, .64, .76, .9, 1]), a, a, [1, 0, 0]); const m = this.foot[k]; m.position.set(e[0], e[1] - .085 - hl, e[2] + .015); m.rotation.set(fp, (k ? p.ryaw : p.lyaw) ?? s * .16, 0); });
    if (this.skirt) { const reach = (y, i) => Math.max(...this.J.map((j, k) => { const f = (k ? p.rfoot : p.lfoot) || [0, 0, 0], v = y > j[1] ? j[i] * clamp((hip[1] - y) / Math.max(.05, hip[1] - j[1])) + hip[i] * (1 - clamp((hip[1] - y) / Math.max(.05, hip[1] - j[1]))) : mix(j[i], f[i], clamp((j[1] - y) / Math.max(.05, j[1] - f[1] - .08))); return Math.abs(v - hip[i]); })) + .082 * h, K = o.skirt, L = K.l * h, sw = p.sway || [0, 0], fl = p.flare || 0, Q = [], a = [], b = [], ws = lerp3(hip, mid, .7), kn = p.lap; for (let i = 0; i < 8; i++) { const u = i / 7; Q.push(kn ? lerp3(lerp3(ws, kn, clamp(u * 2)), [kn[0], kn[1] - L * .55, kn[2] + .02], clamp(u * 2 - 1)) : [ws[0] + sw[0] * u * u, ws[1] - (L + .08) * u, ws[2] + sw[1] * u * u]); const r = mix(o.fem ? .122 : .145, K.r + fl * .24, u ** (K.p || .9)) * h, qy = Q[i][1], need = ax => kn ? 0 : reach(qy, ax) * clamp(u / .3); a.push(Math.max(r, need(0))); b.push(Math.max(r * mix(.74, .95, u), need(2))); } this.skirt.set(Q, a, b, sd, (i, j) => (i / 7) * (K.f || .1) * (j % 2 ? 1 : -1) * (1 + .4 * Math.sin((p.swirl || 0) + j))); }
    const nb = lerp3(mid, ch, .98), hx = [ch[0] + d2[0] * .165 * h + (p.hx || 0), ch[1] + d2[1] * .18 * h + ((o.skull || 1) / h - 1) * .075 + (look.long || 0) + (p.hy || 0), ch[2] + d2[2] * .165 * h + .022 + (p.hz || 0)]; this.neck.set([nb, lerp3(nb, hx, .3), lerp3(nb, hx, .62), lerp3(nb, hx, .95)], [.07, .056, .052, .054].map(v => v * h * (o.neck || 1)), [.062, .054, .052, .056].map(v => v * h * (o.neck || 1)), sd);
    this.head.position.set(...hx); this.head.rotation.set(p.nod || 0, p.look || 0, p.tilt || 0, 'YXZ'); this.head.scale.setScalar(o.skull || 1);
    const lid = clamp(p.lid ?? .12), g = p.gaze || [0, 0]; this.eye.forEach((e, i) => { const s = i ? -1 : 1; e.a.scale.y = e.i.scale.y = Math.max(.02, 1 - lid); e.a.position.y = -lid * .0035; e.i.position.set(s * g[0] * .006, g[1] * .003 - lid * .003, .0008); e.l.position.y = -lid * .0098; e.l.scale.y = mix(1, -.55, lid); e.i.visible = lid < .9; });
    this.brow.forEach((e, i) => { const s = i ? -1 : 1; e.position.y = (o.soft ? .0455 : .043) + (p.brow || 0) * .006; e.rotation.z = -s * (p.worry || 0) * .24; }); const op = clamp(p.mouth || 0); this.maw.scale.set(1 - op * (p.round ? .5 : .15), .25 + op * 2.6, 1); this.maw.position.y = -.0502 * (o.face?.long || 1) - op * .004;
  }
}
const add2 = (add, l) => (add(l.mesh), l);
const _z = new T.Vector3(), _y = new T.Vector3(), _x = new T.Vector3(), _m = new T.Matrix4();
function aim(obj, f, n) { _z.set(...f).normalize(); _y.set(...n).negate(); _x.crossVectors(_y, _z).normalize(); _y.crossVectors(_z, _x); _m.makeBasis(_x, _y, _z); obj.quaternion.setFromRotationMatrix(_m); }

// Where the wrist has to be so that a spot on the hand lands exactly on `at`. The hand points along f with its palm facing n; `by` is the spot, measured from the wrist: x across, y away from the palm, z towards the fingers
const _h = new T.Object3D();
export function wrist(at, f, n, by) { aim(_h, f, n); const v = V(...by).applyQuaternion(_h.quaternion); return [at[0] - v.x, at[1] - v.y, at[2] - v.z]; }
// The spot under fingertip i (0 is the first finger) when it is bent by c. k: 0 left, 1 right
export function tip(k, i, c) { const s = k ? -1 : 1, L = [.036, .042, .039, .031][i], z = L * Math.cos(c) + L * 1.05 * Math.cos(c * 2.15), y = -L * Math.sin(c) - L * 1.05 * Math.sin(c * 2.15), a = s * (i - 1.5) * .05; return [s * (-.0275 + i * .0183) + Math.sin(a) * z, y - .004, .08 - Math.abs(i - 1.3) * .003 + z * Math.cos(a)]; }
// Inside a closed fist, where a handle goes
export const FIST = [0, -.034, .09];
// Where a spot on the hand has ended up, in the space of the person
export const spot = (p, k, by) => V(...by).applyQuaternion(p.hand[k].quaternion).add(p.hand[k].position);

const specs = c => (b, R) => { for (const s of [-1, 1]) { b.ring(.0255, .0026, [s * .036, .021, .0905], c, { rot: [0, s * .3, 0], seg: 8 }); b.box(.003, .004, .085, [s * .073, .026, .045], c, { rot: [0, s * .12, 0] }); } b.box(.016, .003, .003, [0, .026, .096], c); };
export const CAST = {
  ines: { soft: 1, fem: 1, skin: '#c98f6c', lip: '#b8574c', hair: ['knot', '#241519'], top: '#1f7f86', collar: '#efe0c8', cuff: '#efe0c8', legs: '#2a2540', shoe: '#5b2a2a', w: .96, loose: .16, neck: .76, eye: '#3a2012', face: { cheek: .3 } },
  okafor: { skin: '#6a4030', lip: '#5a2f2a', hair: ['crop', '#b8b2ae'], brow: '#b8b2ae', top: '#e9dcc0', collar: '#e9dcc0', sleeve: .6, legs: '#33304a', shoe: '#2a1a1a', w: 1.08, h: 1.04, belly: .28, loose: .14, neck: 1.12, face: { wide: 1.05, jaw: 1.12, broad: 1.5, lips: 1.1, cheek: .6, nose: -.4 }, extra: b => tash(b, '#c8c2be', 1.05, -.0365, .096) },
  nell: { soft: 1, smile: .0034, fem: 0, skin: '#e2ad86', lip: '#c0604e', hair: ['plaits', '#7a3420'], top: '#f0c63a', cuff: '#e0563a', legs: '#f0c63a', shoe: '#e0563a', w: .9, h: .66, skull: .97, neck: .9, loose: .22, arms: 1.05, face: { long: .9, wide: 1.03, jaw: .92, nose: -1.1, cheek: .6, chin: -.8 } },
  pell: { soft: 1, fem: 1, skin: '#e0b79a', lip: '#b8303e', hair: ['curls', '#ece6e2'], brow: '#a89a94', top: '#5a2f9a', skirt: { l: .74, r: .3, f: .13, c: '#5a2f9a', p: 1.05 }, legs: '#4a2580', shoe: '#c8203a', heel: .05, w: .92, h: .97, sleeve: .5, neck: .76, face: { jaw: 1.04, cheek: .5, nose: .6, long: 1.02 } },
  frank: { skin: '#444', hair: ['crop', '#444'], top: '#444', legs: '#444', shoe: '#444', h: 1.09, w: 1.05 },
  bashir: { skin: '#a56c48', lip: '#7a4034', hair: ['beanie', '#1c1214'], hat: '#e8a22e', top: '#2a4a8a', collar: '#e8a22e', skirt: { l: .34, r: .215, f: .03, c: '#2a4a8a', p: .5 }, legs: '#2a2434', shoe: '#5a3020', w: 1.06, h: 1.05, loose: .24, face: { jaw: 1.05, nose: .8, broad: 1.1 } },
  wen: { soft: 1, bright: 1, fem: 1, skin: '#e6bd95', lip: '#b0544a', hair: ['bob', '#14121c'], top: '#d9583b', collar: '#efe0c8', legs: '#2f4a55', shoe: '#2b2b30', w: .87, h: .97, sleeve: .62, loose: .14, neck: .76, face: { long: .97, wide: 1.02, nose: -.9, broad: 1.1, cheek: .4 }, extra: specs('#ffb02e') },
  ros: { soft: 1, bright: 1, fem: 1, skin: '#8a563c', lip: '#a0383a', hair: ['afro', '#24141a'], top: '#f2b42e', legs: '#3a4f9a', shoe: '#efe6d8', w: .9, h: 1.01, loose: .16, neck: .78, face: { broad: 1.3, lips: 1, cheek: .7, nose: -.3 }, extra: b => { for (const s of [-1, 1]) b.ring(.017, .0032, [s * .077, -.052, -.004], '#ffc94a', { rot: [0, 1.2 * s, 0], seg: 6 }); } },
  teodor: { skin: '#dfae8c', lip: '#a86a58', hair: ['sage', '#f1ece4'], brow: '#f1ece4', top: '#b8352e', collar: '#efe0c8', cuff: '#efe0c8', skirt: { l: .72, r: .23, f: .06, c: '#b8352e', p: .7 }, legs: '#6a1f2a', shoe: '#3a2440', w: 1, h: 1.05, loose: .2, face: { nose: 1.3, long: 1.05, jaw: .95, cheek: .4 } },
  mother: { soft: 1, lit: 1, fem: 1, skin: '#fff', hair: ['scarf', '#fff'], top: '#fff', skirt: { l: .54, r: .24, f: .08, c: '#fff' }, legs: '#fff', shoe: '#fff', w: .97, h: .98, loose: .16, neck: .78, face: { cheek: .3 } },
};
export function rabbit(mat) { // Arthur
  const b = new Build(), c = '#efe6d6', d = '#e58a7a'; b.taper(.13, .1, .085, .075, .2, [0, .15, 0], c).rock(.075, [.9, .92, 1.1], [0, .31, .012], c, { seed: 5, rough: .12 }); for (const s of [-1, 1]) { b.slab([[-.02, 0], [-.032, .13], [-.008, .23], [.018, .2], [.024, .02]], .022, [s * .032, .355, -.01], c, { rot: [-.12, 0, -s * .16] }).slab([[-.01, .02], [-.018, .12], [-.004, .19], [.008, .16], [.012, .03]], .004, [s * .032, .356, .003], d, { rot: [-.12, 0, -s * .16] }); b.taper(.04, .04, .05, .05, .13, [s * .085, .17, .02], c, { rot: [0, 0, s * .8] }).taper(.055, .09, .05, .05, .07, [s * .045, .035, .035], c); b.box(.012, .016, .006, [s * .028, .325, .088], '#1a1016'); } b.box(.016, .01, .01, [0, .296, .095], d).slab([[-.05, .03], [-.05, -.03], [0, 0], [.05, -.03], [.05, .03], [0, 0]], .012, [0, .235, .055], '#2f8f86'); return b.mesh(mat);
}
// People made of light: only their planes and edges show, and they arrive from the ground up
export const lightMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: { on: { value: 0 }, y0: { value: 0 }, time: { value: 0 }, gain: { value: 1 } }, vertexShader: 'varying vec3 w,v,nn;void main(){nn=normalMatrix*normal;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;v=(viewMatrix*p).xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: `uniform float on,y0,time,gain;varying vec3 w,v,nn;float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5);}void main(){vec3 n=normalize(nn),e=normalize(-v);if(dot(n,e)<0.)n=-n;float k=(w.y-y0)/1.75,g=h(floor(w*vec3(26.,34.,26.)));if(on*1.5-k-g*.42<0.)discard;float f=1.-abs(dot(n,e)),l=.5+.5*dot(n,normalize(vec3(.5,.7,.5)));l=l>.74?1.:l>.5?.62:.34;float edge=1.-smoothstep(0.,.12,on*1.5-k-g*.42);
vec3 c=mix(vec3(1.,.24,.03),vec3(1.,.66,.22),l)*(.34+l*.95)+vec3(1.,.6,.25)*pow(f,2.5)*.7+vec3(1.6,1.,.45)*edge;gl_FragColor=vec4(c*gain,1.);}` });
