import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as G from './geometry.ts';
import * as X from './textures.ts';
import * as P from '../data/parts.ts';
import { LAYOUT, type Key } from '../data/layout.ts';
import { SWITCH_BY_ID } from '../data/switches.ts';
import { find, type Build } from '../build.ts';

const { mm, Y, keyX, keyZ } = G;
export type Layer = 'keycaps' | 'case' | 'switches' | 'stabs' | 'plate' | 'plateFoam' | 'peFoam' | 'pcb' | 'caseFoam' | 'desk';
/** Lift of each layer in the exploded view, in key units, bottom to top. */
const LIFT = { tub: 1.9, caseFoam: 3.2, pcb: 4.5, peFoam: 5.55, plateFoam: 6.55, plate: 7.75, stabs: 8.35, switches: 9.55, caseTop: 11.15, keycaps: 12.7 };
type Node = keyof typeof LIFT;
const NODE_LAYER: Record<Node, Layer> = { tub: 'case', caseTop: 'case', caseFoam: 'caseFoam', pcb: 'pcb', peFoam: 'peFoam', plateFoam: 'plateFoam', plate: 'plate', stabs: 'stabs', switches: 'switches', keycaps: 'keycaps' };
export interface Anchor { layer: Layer; x: number; y: number }

const ease = (t: number) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const ghost = (hex: string, alpha: number) => ({ color: hex, transparent: true, opacity: alpha, depthWrite: false });

export class BoardView {
  onKey: (code: string, down: boolean, stamp: number) => void = () => {};
  onLayer: (l: Layer) => void = () => {}; onAnchors: (a: Anchor[] | null) => void = () => {}; onHover: (l: Layer | null) => void = () => {};
  readonly renderer: T.WebGLRenderer; private scene = new T.Scene(); private cam = new T.PerspectiveCamera(28, 1, .5, 220); private orbit: OrbitControls;
  private rig = new T.Group(); private nodes = {} as Record<Node, T.Group>; private caps = new Map<string, { m: T.Mesh; p: number; to: number }>();
  private weight = new T.Group(); private desk = new T.Group(); private b: Build | null = null; private mats: Record<string, T.Material> = {};
  private boom = 0; private boomTo = 0; private boomT = 1; private boomFrom = 0; private need = true; private last = 0; private sel: Layer | null = null; private hover: Layer | null = null;
  private view = { from: new T.Vector3(), to: new T.Vector3(), tf: new T.Vector3(), tt: new T.Vector3(), t: 1 }; private ray = new T.Raycaster(); private legend: T.CanvasTexture | null = null; private inset = { l: 0, r: 0, t: 0, b: 0 };
  frames: number[] = []; private sun: T.DirectionalLight;

  constructor(el: HTMLElement) {
    const r = this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = .86; r.shadowMap.autoUpdate = false;
    el.append(r.domElement); r.domElement.style.touchAction = 'none';
    this.scene.background = new T.Color('#c3c6bf'); this.scene.fog = new T.Fog('#c3c6bf', 46, 105);
    this.scene.environment = this.studio(r); this.scene.environmentIntensity = .85;
    const sun = this.sun = new T.DirectionalLight('#fff3e2', 2.5); sun.position.set(-12, 22, 13); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -13, near: 4, far: 60 }); this.scene.add(sun, sun.target);
    const fill = new T.DirectionalLight('#dce8ff', .8); fill.position.set(16, 9, 2); this.scene.add(fill);
    this.scene.add(this.rig, this.desk); this.rig.rotation.x = G.TILT; this.rig.add(this.weight);
    for (const k of Object.keys(LIFT) as Node[]) { this.nodes[k] = new T.Group(); this.nodes[k].userData.node = k; this.rig.add(this.nodes[k]); }
    this.orbit = new OrbitControls(this.cam, r.domElement); Object.assign(this.orbit, { enableDamping: true, dampingFactor: .09, enablePan: matchMedia('(pointer: coarse)').matches, minDistance: 14, maxDistance: 62, maxPolarAngle: 1.48, minPolarAngle: .12, rotateSpeed: .65 }); this.orbit.addEventListener('change', () => { this.need = true; }); this.orbit.addEventListener('start', () => { this.view.t = 1; });
    new ResizeObserver(() => this.resize()).observe(el); this.pointer(r.domElement); this.resize(); this.aim(false, true);
    r.setAnimationLoop(t => this.tick(t));
    r.domElement.addEventListener('webglcontextrestored', () => { this.need = true; });
  }

  /** Soft boxes round the bench, baked once into the reflection map. */
  private studio(r: T.WebGLRenderer) {
    const s = new T.Scene(); s.background = new T.Color('#8f938e'); const panel = (w: number, h: number, x: number, y: number, z: number, i: number, c = '#fff') => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    panel(14, 7, -7, 11, 4, 7, '#fff5e8'); panel(18, 3, 4, 9, -11, 5); panel(4, 9, 14, 5, 3, 2.6, '#e2ecff'); panel(24, 24, 0, -6, 0, .5, '#8f867a'); panel(5, 2, -3, 6, 14, 2); panel(26, 5, 0, 1, 17, 1.15, '#f4efe6');
    const p = new T.PMREMGenerator(r), e = p.fromScene(s, .035).texture; p.dispose(); return e;
  }

  // ------------------------------------------------------------ materials

  private metal(hex: string, rough: number, brush = true) { return new T.MeshPhysicalMaterial({ color: hex, metalness: 1, roughness: rough, roughnessMap: brush ? X.brushed() : X.grain(256, .9, 45), bumpMap: brush ? X.brushed() : X.grain(256, .9, 45), bumpScale: brush ? .25 : .12, anisotropy: brush ? .55 : 0 }); }
  private caseMat(b: Build): T.Material {
    const c = find(P.CASES, b.case), hex = c.colors[+b.caseColor % c.colors.length];
    if (c.look === 'metal') { const m = this.metal(hex, .62, false); m.metalness = .5; return m; }
    if (c.look === 'wood') return new T.MeshPhysicalMaterial({ map: b.case === 'walnut' ? X.wood('#6b4a33', '#20120a', .11, 'walnut') : X.wood('#8a452b', '#33100a', .11, 'mahogany'), roughness: .5, clearcoat: .22, clearcoatRoughness: .4 });
    if (c.look === 'frost') return new T.MeshPhysicalMaterial({ color: hex, roughness: .55, roughnessMap: X.grain(256, .9, 40), transparent: true, opacity: .8, sheen: 1, sheenRoughness: .5, sheenColor: new T.Color('#ffffff'), emissive: hex, emissiveIntensity: .09, side: T.FrontSide });
    if (c.look === 'clear') return new T.MeshPhysicalMaterial({ color: hex, roughness: .06, clearcoat: 1, clearcoatRoughness: .03, transparent: true, opacity: .42, side: T.DoubleSide, depthWrite: false, specularIntensity: 1, emissive: hex, emissiveIntensity: .05 });
    return new T.MeshPhysicalMaterial({ color: hex, roughness: .6, bumpMap: X.grain(256, 1.2, 60), bumpScale: .5 });
  }
  private plateMat(p: P.PlatePart): T.Material {
    if (p.look === 'metal') return this.metal(p.color, .5);
    if (p.look === 'carbon') return new T.MeshPhysicalMaterial({ map: X.carbon(), roughness: .42, clearcoat: .6, clearcoatRoughness: .25 });
    if (p.look === 'frost') return new T.MeshPhysicalMaterial({ color: p.color, roughness: .5, transparent: true, opacity: .72, emissive: p.color, emissiveIntensity: .08 });
    return new T.MeshPhysicalMaterial({ color: p.color, roughness: p.id === 'fr4' ? .55 : .48 });
  }
  private foam = (hex: string) => new T.MeshStandardMaterial({ color: hex, roughness: 1, bumpMap: X.grain(256, 1.4, 100), bumpScale: 1.6 });

  // ------------------------------------------------------------ building the board

  private clear(g: T.Group) { for (const c of [...g.children]) { g.remove(c); c.traverse(o => { const m = o as T.Mesh; if (m.isMesh || (o as T.Line).isLine) { m.geometry.dispose(); for (const x of [m.material].flat()) x.dispose(); if ((m as T.InstancedMesh).isInstancedMesh) (m as T.InstancedMesh).dispose(); } }); } }
  private put(n: T.Group, g: T.BufferGeometry, m: T.Material, shadow = true) { const o = new T.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; n.add(o); return o; }
  private many(n: T.Group, g: T.BufferGeometry, m: T.Material, y = 0) { const o = new T.InstancedMesh(g, m, LAYOUT.keys.length), t = new T.Matrix4(); LAYOUT.keys.forEach((k, i) => o.setMatrixAt(i, t.makeTranslation(keyX(k), y, keyZ(k)))); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); n.add(o); }
  /** A missing layer keeps an outline in the exploded view, so there is something to click. */
  private outline(n: T.Group, y: number) {
    const w = (LAYOUT.cols + .3) / 2, d = (LAYOUT.rows + .3) / 2, l = new T.LineLoop(new T.BufferGeometry().setFromPoints([[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => new T.Vector3(x, y * mm, z))), new T.LineBasicMaterial({ color: '#4d5550', transparent: true, opacity: 0 }));
    const f = new T.Mesh(new T.PlaneGeometry(w * 2, d * 2).rotateX(-Math.PI / 2).translate(0, y * mm, 0), new T.MeshBasicMaterial(ghost('#f3f4ee', 0))); l.userData.ghost = .75; f.userData.ghost = .16; n.add(l, f);
  }

  set(b: Build) {
    const o = this.b, ch = (...f: (keyof Build)[]) => !o || f.some(k => o[k] !== b[k]), N = this.nodes; this.b = { ...b };
    const cas = find(P.CASES, b.case);
    if (ch('capMat', 'profile', 'thick', 'capColor')) this.buildCaps(b, ch('profile', 'thick'), ch('capColor', 'profile'));
    if (ch('switch', 'films', 'lube')) {
      const s = SWITCH_BY_ID.get(b.switch)!, H = (hex: string, clear: boolean) => new T.MeshPhysicalMaterial({ color: hex, roughness: clear ? .22 : .5, transparent: clear, opacity: clear ? .72 : 1 });
      this.clear(N.switches); this.many(N.switches, G.switchParts.bottom(), H(s.colors[1], s.bottom === 'pc')); this.many(N.switches, G.switchParts.stem(), new T.MeshPhysicalMaterial({ color: s.colors[2], roughness: b.lube === '1' ? .28 : .5, clearcoat: b.lube === '1' ? .5 : 0 }));
      this.many(N.switches, G.switchParts.pins(), new T.MeshStandardMaterial({ color: '#c98f57', metalness: 1, roughness: .35 })); if (b.films === '1') this.many(N.switches, G.switchParts.film(), new T.MeshPhysicalMaterial({ color: '#e8743b', roughness: .4 }), 1.1 * mm);
      this.many(N.switches, G.switchParts.top(), H(s.colors[0], s.top === 'pc'));
    }
    if (ch('stabs')) { const g = G.stabParts(), t = b.stabs === 'tuned'; this.clear(N.stabs); this.put(N.stabs, g.housings, new T.MeshPhysicalMaterial({ color: t ? '#e9e6dc' : '#2a2c2f', roughness: .5 })); this.put(N.stabs, g.wires, new T.MeshStandardMaterial({ color: t ? '#d8b56a' : '#9aa0a5', metalness: 1, roughness: t ? .25 : .5 })); }
    if (ch('plate', 'mount')) {
      const p = find(P.PLATES, b.plate); this.clear(N.plate); if (p.id === 'none') this.outline(N.plate, -.7); else this.put(N.plate, G.sheet(0, p.mm, 14, { bevel: p.look === 'metal', stabs: true }), this.plateMat(p));
      const mp = b.mount === 'tray' ? null : G.mountParts(b.mount); if (mp && p.id !== 'none') this.put(N.plate, mp, b.mount === 'top' ? this.metal('#9ba1a6', .5) : new T.MeshStandardMaterial({ color: b.mount === 'oring' ? '#b5402f' : '#3a3f45', roughness: .9 }));
      if (mp && p.id === 'none') this.put(N.plate, mp, new T.MeshStandardMaterial({ color: '#3a3f45', roughness: .9 }));
    }
    if (ch('plateFoam')) { const f = find(P.PLATE_FOAMS, b.plateFoam); this.clear(N.plateFoam); f.fill ? this.put(N.plateFoam, G.sheet(-1.65, 2.6, 14.4, { w: LAYOUT.cols + .1, d: LAYOUT.rows + .1 }), this.foam(f.color)) : this.outline(N.plateFoam, -3); }
    if (ch('peFoam', 'pads')) {
      const f = find(P.PE_FOAMS, b.peFoam), p = find(P.PADS, b.pads); this.clear(N.peFoam);
      if (f.fill) this.put(N.peFoam, G.sheet(-4.7, .28, 0, { w: LAYOUT.cols + .1, d: LAYOUT.rows + .1 }), new T.MeshPhysicalMaterial({ color: f.color, roughness: .55, transparent: true, opacity: .82, sheen: .6 })); else if (!p.fill) this.outline(N.peFoam, -4.8);
      if (p.fill) this.many(N.peFoam, G.switchParts.pad(), this.foam(p.color), -4.68 * mm);
    }
    if (ch('tape')) {
      this.clear(N.pcb); const e = new T.MeshPhysicalMaterial({ map: X.pcb(), roughness: .42, clearcoat: .35, clearcoatRoughness: .3 }); this.put(N.pcb, G.sheet(Y.pcbTop, Y.pcbT, 0, { fit: true, w: LAYOUT.cols + .1, d: LAYOUT.rows + .1 }), e);
      for (let i = 0; i < +b.tape; i++) this.put(N.pcb, G.sheet(Y.pcbTop - Y.pcbT - .02 - i * .22, .2, 0, { w: LAYOUT.cols - .15 - i * .22, d: LAYOUT.rows - .15 - i * .22 }), new T.MeshStandardMaterial({ color: ['#4f86b5', '#5b93c2', '#6a9fcb'][i], roughness: .85, bumpMap: X.grain(256, 1, 90), bumpScale: .8 }));
    }
    if (ch('caseFoam')) { const f = find(P.CASE_FOAMS, b.caseFoam); this.clear(N.caseFoam); f.fill ? this.put(N.caseFoam, G.sheet(-8.6, 2.9, 0, { w: LAYOUT.cols + .1, d: LAYOUT.rows + .1 }), b.caseFoam === 'silicone' ? new T.MeshPhysicalMaterial({ color: f.color, roughness: .35, clearcoat: .3 }) : this.foam(f.color)) : this.outline(N.caseFoam, -10); }
    if (ch('case', 'caseColor', 'mount', 'forceBreak')) {
      this.clear(N.caseTop); this.clear(N.tub); const m = this.caseMat(b); const top = this.put(N.caseTop, G.caseTop(), m), tub = this.put(N.tub, G.caseTub(cas.wall), m.clone()); if (cas.look === 'clear' || cas.look === 'frost') top.renderOrder = tub.renderOrder = 1;
      if (b.mount === 'tray') this.put(N.tub, G.posts(), this.metal('#b59a5f', .45, false));
      if (b.forceBreak === '1') for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]]) { const t = new T.BoxGeometry(1, .12 * mm, .26).translate(x * 7.6, -1.62 * mm, z * (G.CASE_D / 2 - .16)); this.put(N.tub, t, new T.MeshStandardMaterial({ color: '#d9c25a', roughness: .8 })); }
    }
    if (ch('weight')) { this.clear(this.weight); const w = find(P.WEIGHTS, b.weight); if (w.mass) this.put(this.weight, G.weight(), this.metal(w.color, .34)); }
    if (ch('desk')) this.buildDesk(b.desk === 'mat');
    this.place(); this.tint(); this.renderer.shadowMap.needsUpdate = this.need = true;
  }
  private shapes = new Map<string, T.BufferGeometry>();
  private buildCaps(b: Build, shape: boolean, ink: boolean) {
    const p = find(P.PROFILES, b.profile), m = find(P.CAP_MATS, b.capMat), c = find(P.CAP_COLORS, b.capColor);
    if (ink) { this.legend?.dispose(); this.legend = X.legends(c, p.top * (p.id === 'sa' || p.id === 'mt3' ? .86 : 1)); }
    const mat = new T.MeshPhysicalMaterial({ map: this.legend, roughness: m.rough, bumpMap: X.grain(256, 1.1, 90, 1), bumpScale: m.id === 'pbt' ? .32 : m.id === 'pom' ? .12 : .1, clearcoat: m.id === 'abs' ? .32 : m.id === 'pom' ? .12 : 0, clearcoatRoughness: m.id === 'abs' ? .34 : .5 });
    this.mats.cap?.dispose(); this.mats.cap = mat;
    if (!shape) { for (const k of this.caps.values()) k.m.material = mat; return; }
    for (const g of this.shapes.values()) g.dispose(); this.shapes.clear(); for (const k of this.caps.values()) { this.nodes.keycaps.remove(k.m); k.m.geometry.dispose(); }
    for (const k of LAYOUT.keys) {
      const id = `${k.w}/${k.row}/${k.code === 'Space'}`; let g = this.shapes.get(id); if (!g) this.shapes.set(id, g = G.capGeometry(k.w, k.row, p, find(P.THICKNESS, b.thick).mm, k.code === 'Space'));
      const o = new T.Mesh(G.capFor(k, g), mat); o.position.set(keyX(k), Y.capSeat * mm, keyZ(k)); o.castShadow = o.receiveShadow = true; this.nodes.keycaps.add(o); const old = this.caps.get(k.code); this.caps.set(k.code, { m: o, p: old?.p ?? 0, to: old?.to ?? 0 });
    }
  }
  refreshInk() { if (this.b) { const b = this.b; this.b = null; this.set(b); } } // once the legend font has loaded
  private buildDesk(mat: boolean) {
    this.clear(this.desk);
    const top = this.put(this.desk, new T.PlaneGeometry(260, 200).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: X.wood('#a99a86', '#5f5040', .8, 'bench', 5), roughness: .62 }), false); (top.material as T.MeshStandardMaterial).map!.repeat.set(5.2, 7.4); top.position.y = -.001;
    if (mat) { const s = new T.Shape(), w = 17, d = 7.4, r = .7; s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.quadraticCurveTo(w, -d, w, -d + r); s.lineTo(w, d - r); s.quadraticCurveTo(w, d, w - r, d); s.lineTo(-w + r, d); s.quadraticCurveTo(-w, d, -w, d - r); s.lineTo(-w, -d + r); s.quadraticCurveTo(-w, -d, -w + r, -d); const g = new T.ExtrudeGeometry(s, { depth: .14, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 2 }).rotateX(-Math.PI / 2).translate(0, .05, 0); this.put(this.desk, g, new T.MeshStandardMaterial({ map: X.felt('#5a6462'), roughness: 1 })); }
  }

  // ------------------------------------------------------------ exploded view

  private place() {
    const e = ease(this.boom), matH = this.b?.desk === 'mat' ? .24 : 0, z = G.CASE_D / 2;
    this.rig.position.y = matH - (G.underside(z) * Math.cos(G.TILT) - z * Math.sin(G.TILT));
    for (const k of Object.keys(LIFT) as Node[]) this.nodes[k].position.y = LIFT[k] * e;
    this.weight.position.y = G.underside(0) + .012; this.weight.rotation.x = Math.atan(Math.tan(G.TILT)) * 1; this.weight.position.y += (Y.floor - Y.bottom) * mm * .25 * (1 - e) - .05 * e; this.weight.visible = e > .02;
    this.rig.traverse(o => { if (o.userData.ghost) { const m = (o as T.Mesh).material as T.Material; m.opacity = o.userData.ghost * e; o.visible = e > .02; } });
  }
  get exploded() { return this.boomTo === 1; }
  explode(on: boolean, instant = false) { if (on === this.exploded && !instant) return; this.boomTo = +on; this.boomFrom = this.boom; this.boomT = instant ? 1 : 0; if (instant) { this.boom = +on; this.place(); } if (!on) this.sel = null; this.tint(); this.aim(on, instant); this.need = true; this.renderer.shadowMap.needsUpdate = true; }
  select(l: Layer | null) { this.sel = l; this.tint(); }
  private tint() {
    for (const k of Object.keys(LIFT) as Node[]) { const on = this.exploded && NODE_LAYER[k] === this.hover && this.hover !== this.sel ? .13 : 0; // the chosen part keeps its true color
      this.nodes[k].traverse(o => { const m = (o as T.Mesh).material as T.MeshStandardMaterial | undefined; if (m?.emissive) { m.userData.e ??= [m.emissive.clone(), m.emissiveIntensity]; if (on) { m.emissive.set('#e07b39'); m.emissiveIntensity = on; } else { m.emissive.copy(m.userData.e[0]); m.emissiveIntensity = m.userData.e[1]; } } }); }
    this.need = true;
  }

  // ------------------------------------------------------------ camera

  /** Space covered by panels, in pixels, so the board is centred in what is left. */
  setInset(l: number, r: number, t: number, b: number, instant = false) { this.inset = { l, r, t, b }; this.resize(); this.aim(this.exploded, instant); }
  aim(boom: boolean, instant = false) {
    const el = this.renderer.domElement.parentElement!, w = Math.max(200, el.clientWidth - this.inset.l - this.inset.r), h = Math.max(200, el.clientHeight - this.inset.t - this.inset.b), full = el.clientHeight, tan = Math.tan(this.cam.fov * Math.PI / 360);
    const dir = boom ? new T.Vector3(-.36, .4, 1) : new T.Vector3(-.07, 1, 1), at = new T.Vector3(0, boom ? 6.6 : .75, boom ? 0 : .25); dir.normalize();
    // Closest distance at which every corner of the board stays inside the free area.
    const f = dir.clone().negate(), side = new T.Vector3().crossVectors(f, new T.Vector3(0, 1, 0)).normalize(), up = new T.Vector3().crossVectors(side, f), tx = tan * w / full * .95, ty = tan * h / full * .94, p = new T.Vector3(); let d = 14;
    const yTop = boom ? LIFT.keycaps + 1.2 : 1.6, spread = boom && w > 620 ? 2.8 : 0; // room for the layer names on the right
    for (const x of [-G.CASE_W / 2, G.CASE_W / 2 + spread]) for (const y of [0, yTop]) for (const z of [-G.CASE_D / 2, G.CASE_D / 2]) { p.set(x, y, z).sub(at); const deep = p.dot(f); d = Math.max(d, Math.abs(p.dot(side)) / tx - deep, Math.abs(p.dot(up)) / ty - deep); }
    this.orbit.maxDistance = Math.max(62, d * 1.3);
    const v = this.view; v.from.copy(this.cam.position); v.tf.copy(this.orbit.target); v.to.copy(at).addScaledVector(dir, d); v.tt.copy(at); v.t = instant ? 1 : 0; if (instant) { this.cam.position.copy(v.to); this.orbit.target.copy(at); this.orbit.update(); } this.need = true;
  }
  private resize() {
    const el = this.renderer.domElement.parentElement!, w = el.clientWidth || 1, h = el.clientHeight || 1, i = this.inset;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, w * h > 1.6e6 ? 1.25 : 2) * this.quality); this.renderer.setSize(w, h); this.cam.aspect = w / h; this.cam.setViewOffset(w, h, (i.r - i.l) / 2, (i.b - i.t) / 2, w, h); this.cam.updateProjectionMatrix(); this.need = true;
  }

  // ------------------------------------------------------------ keys and pointer

  key(code: string, down: boolean) { const k = this.caps.get(code); if (k) { k.to = +down; this.need = true; } }
  private hit(e: { clientX: number; clientY: number }): { key?: Key; layer?: Layer } | null {
    const r = this.renderer.domElement.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.cam);
    if (this.exploded) { // nearest layer box along the ray
      let best = Infinity, l: Layer | undefined; const box = new T.Box3(), v = new T.Vector3(), inv = this.rig.matrixWorld.clone().invert(), ray = this.ray.ray.clone().applyMatrix4(inv);
      const span: Record<Node, [number, number]> = { keycaps: [5, 18], caseTop: [-1.6, 8.8], switches: [-8, 11], stabs: [-4, 10], plate: [-1.5, .2], plateFoam: [-4.3, -1.6], peFoam: [-5, -4.2], pcb: [-7.2, -5], caseFoam: [-11.5, -8.6], tub: [-14, -1.6] };
      for (const k of Object.keys(LIFT) as Node[]) { if (k === 'stabs') continue; const y = this.nodes[k].position.y, w = (k === 'tub' || k === 'caseTop' ? G.CASE_W : LAYOUT.cols + .3) / 2, d = (k === 'tub' || k === 'caseTop' ? G.CASE_D : LAYOUT.rows + .3) / 2; box.min.set(-w, y + span[k][0] * mm - .05, -d); box.max.set(w, y + span[k][1] * mm + .05, d); if (ray.intersectBox(box, v)) { const q = v.distanceTo(ray.origin); if (q < best) { best = q; l = NODE_LAYER[k]; } } }
      return l ? { layer: l } : null;
    }
    const h = this.ray.intersectObjects([...this.caps.values()].map(c => c.m), false)[0]; if (h) for (const [code, c] of this.caps) if (c.m === h.object) return { key: LAYOUT.keys.find(k => k.code === code) };
    return null;
  }
  private pointer(el: HTMLCanvasElement) {
    const held = new Map<number, string>(); let start: [number, number, Layer | undefined] | null = null;
    el.addEventListener('pointerdown', e => {
      const h = this.hit(e); start = [e.clientX, e.clientY, h?.layer];
      if (h?.key && e.button === 0) { held.set(e.pointerId, h.key.code); this.orbit.enabled = false; el.setPointerCapture(e.pointerId); this.onKey(h.key.code, true, e.timeStamp); }
    }, { capture: true });
    const up = (e: PointerEvent) => { const c = held.get(e.pointerId); if (c) { held.delete(e.pointerId); this.onKey(c, false, 0); if (!held.size) this.orbit.enabled = true; } else if (start?.[2] && e.type === 'pointerup' && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 6) this.onLayer(start[2]); start = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    let queued = false; el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || queued || e.buttons) return; queued = true; requestAnimationFrame(() => { queued = false; const h = this.hit(e), l = h?.layer ?? null; el.style.cursor = h ? 'pointer' : 'grab'; if (l !== this.hover) this.setHover(l); }); });
    el.addEventListener('pointerleave', () => this.hover && this.setHover(null));
  }
  setHover(l: Layer | null) { this.hover = l; this.tint(); this.onHover(l); }

  // ------------------------------------------------------------ drawing: only when something moved

  private anchors() {
    if (this.boom < .55 || !this.exploded) { this.onAnchors(null); return; }
    const el = this.renderer.domElement, v = new T.Vector3(), out: Anchor[] = [], az = this.orbit.getAzimuthalAngle(), side = G.CASE_W / 2, seen = new Set<Layer>();
    const mid: Partial<Record<Node, number>> = { keycaps: 11, caseTop: 3, switches: 1, plate: -.7, stabs: 4, plateFoam: -3, peFoam: -4.8, pcb: -5.8, caseFoam: -10, tub: -8 };
    for (const k of ['keycaps', 'switches', 'stabs', 'plate', 'plateFoam', 'peFoam', 'pcb', 'caseFoam', 'tub'] as Node[]) { if (seen.has(NODE_LAYER[k])) continue; seen.add(NODE_LAYER[k]); v.set(side - (k === 'tub' ? 0 : .4), this.nodes[k].position.y + mid[k]! * mm, (Math.cos(az) > 0 ? 1 : -1) * 1.6); this.rig.localToWorld(v).project(this.cam); out.push({ layer: NODE_LAYER[k], x: (v.x + 1) / 2 * el.clientWidth, y: (1 - v.y) / 2 * el.clientHeight }); }
    this.onAnchors(out);
  }
  private turn = 0; private pace: number[] = []; private quality = 1;
  /** Slower graphics: draw fewer pixels rather than fewer frames. */
  private adapt(ms: number) { if (ms > 250) return; this.pace.push(ms); if (this.pace.length < 24) return; const mid = [...this.pace].sort((a, b) => a - b)[12]; this.pace = []; if (mid > 24 && this.quality > .7) { this.quality *= .8; this.resize(); } }
  private tick(t: number) {
    const raw = t - this.last, dt = Math.min(.05, raw / 1000); this.last = t; let moving = false;
    if (this.boomT < 1) { this.boomT = Math.min(1, this.boomT + dt / .8); this.boom = this.boomFrom + (this.boomTo - this.boomFrom) * this.boomT; this.place(); moving = true; }
    const v = this.view; if (v.t < 1) { v.t = Math.min(1, v.t + dt / .85); const e = ease(v.t); this.cam.position.lerpVectors(v.from, v.to, e); this.orbit.target.lerpVectors(v.tf, v.tt, e); moving = true; }
    const travel = (SWITCH_BY_ID.get(this.b?.switch ?? '')?.travel ?? 4) * mm;
    for (const c of this.caps.values()) if (c.p !== c.to) { const s = dt / (c.to ? .028 : .055); c.p = c.to ? Math.min(1, c.p + s) : Math.max(0, c.p - s); c.m.position.y = (Y.capSeat * mm) - travel * c.p; moving = true; }
    const far = this.cam.position.distanceTo(this.orbit.target), fog = this.scene.fog as T.Fog; fog.near = far + 14; fog.far = far * 1.7 + 50;
    this.orbit.update(); if (!moving && !this.need) { this.pace = []; return; } this.need = false; this.adapt(raw);
    const a = performance.now(); this.renderer.render(this.scene, this.cam); this.frames.push(performance.now() - a); if (this.frames.length > 300) this.frames.shift(); this.anchors();
  }
  /** Draws once and waits for the GPU, for measuring. */
  time() { const g = this.renderer.getContext(), a = performance.now(); this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.scene, this.cam); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); return performance.now() - a; }
  info() { const i = this.renderer.info.render; return { calls: i.calls, triangles: i.triangles }; }
}
