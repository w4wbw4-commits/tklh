/**
 * Live 3D sketch of one decor piece (kosha · entrance · reception table) for «صمّم تنسيقك».
 * One parametric builder per kind: the catalog tags of the chosen design pick the backdrop
 * (arches · wave · drapes · frames · mirrors · plain), stage and candles; the studio choices paint it.
 * It is a sketch of colours and flower amount only: the real photo stays the reference.
 * Loaded with import() when the studio opens, so three.js never reaches the main bundle.
 */
import * as T3 from "three";
import { STUDIO_HEX, type StudioColour, type PieceKind, type DensityKey, type LightKey } from "@/design/studio";

export interface PieceLook { flowers: StudioColour[]; sofa: StudioColour; back: StudioColour; top: StudioColour; density: DensityKey; light: LightKey }
interface Info { look: T3.Vector3; dist: number; hgt: number }

// three.js colour management converts these sRGB values to linear, so burgundy stays burgundy.
const col = (n: StudioColour) => new T3.Color(STUDIO_HEX[n] ?? STUDIO_HEX.white);
const has = (tags: string[], t: string) => tags.includes(t);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
interface MatOpt { r?: number; m?: number; e?: number; ei?: number; t?: number }
const mat = (c: T3.ColorRepresentation, o: MatOpt = {}) => new T3.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.75, metalness: o.m ?? 0, ...(o.e ? { emissive: o.e, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.t ? { transparent: true, opacity: o.t } : {}) });
const shadowy = <M extends T3.Mesh>(m: M, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };
const LIGHT_UNITS = Math.PI; // the reference intensities were written for the older light units

/* ---------- shapes ---------- */
function rounded(w: number, h: number, r: number) { const s = new T3.Shape(), x = -w / 2, y = 0; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function archShape(w: number, h: number) { const s = new T3.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(-r, h - r); s.absarc(0, h - r, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(-r, 0); return s; }
function waveShape(w: number, h: number, amp: number, n: number) { const s = new T3.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h); for (let i = 0; i <= 40; i++) { const x = -w / 2 + (w * i) / 40; s.lineTo(x, h + amp * Math.sin((i / 40) * Math.PI * n)); } s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0); return s; }
const extrude = (shape: T3.Shape, depth: number, bevel = 0.02) => new T3.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 24 });

/* ---------- parts ---------- */
function flowerCluster(group: T3.Object3D, cx: number, cy: number, cz: number, spreadX: number, spreadY: number, spreadZ: number, count: number, colors: StudioColour[]) {
  const geo = new T3.IcosahedronGeometry(1, 1), leafGeo = new T3.SphereGeometry(1, 8, 6);
  const cols: StudioColour[] = colors.length ? colors : ["white"], weights = cols.map((_, i) => (i === 0 ? 0.55 : 0.45 / Math.max(1, cols.length - 1)));
  const inst = new T3.InstancedMesh(geo, mat(0xffffff, { r: 0.85 }), count); inst.castShadow = true;
  const leaves = new T3.InstancedMesh(leafGeo, mat(col("green").multiplyScalar(0.75), { r: 0.9 }), Math.round(count * 0.45)); leaves.castShadow = true;
  const m = new T3.Matrix4(), q = new T3.Quaternion(), sc = new T3.Vector3(), p = new T3.Vector3(), c = new T3.Color();
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
    p.set(cx + Math.cos(a) * rr * spreadX, cy + (rnd() - 0.35) * spreadY * (1 - rr * 0.4), cz + Math.sin(a) * rr * spreadZ);
    const s = 0.04 + rnd() * 0.035; sc.set(s, s * 0.8, s); q.setFromEuler(new T3.Euler(rnd(), rnd(), rnd()));
    m.compose(p, q, sc); inst.setMatrixAt(i, m);
    let k = 0, r = rnd(); while (k < weights.length - 1 && r > weights[k]) { r -= weights[k]; k++; }
    c.copy(col(cols[k])).offsetHSL(0, 0, (rnd() - 0.5) * 0.08); inst.setColorAt(i, c);
  }
  for (let i = 0; i < leaves.count; i++) {
    const a = rnd() * Math.PI * 2, rr = 0.7 + rnd() * 0.45;
    p.set(cx + Math.cos(a) * rr * spreadX, cy + (rnd() - 0.55) * spreadY, cz + Math.sin(a) * rr * spreadZ);
    sc.set(0.06, 0.012, 0.028); q.setFromEuler(new T3.Euler(rnd() * 3, rnd() * 3, rnd() * 3)); m.compose(p, q, sc); leaves.setMatrixAt(i, m);
  }
  group.add(inst, leaves);
}
function sofa(group: T3.Object3D, color: StudioColour, w = 2.1) {
  const c = col(color), g = new T3.Group();
  const seat = shadowy(new T3.Mesh(extrude(rounded(w, 0.32, 0.12), 0.7, 0.05), mat(c, { r: 0.9 }))); seat.position.set(0, 0.14, -0.35);
  const back = new T3.Shape(); back.moveTo(-w / 2, 0); back.bezierCurveTo(-w / 2, 0.55, -w * 0.25, 0.78, 0, 0.7); back.bezierCurveTo(w * 0.25, 0.78, w / 2, 0.55, w / 2, 0); back.lineTo(-w / 2, 0);
  const b = shadowy(new T3.Mesh(extrude(back, 0.22, 0.06), mat(c, { r: 0.9 }))); b.position.set(0, 0.4, -0.42);
  const cush = shadowy(new T3.Mesh(extrude(rounded(w - 0.3, 0.12, 0.06), 0.5, 0.04), mat(c.clone().offsetHSL(0, 0, 0.04), { r: 0.95 }))); cush.position.set(0, 0.48, -0.18);
  const base = shadowy(new T3.Mesh(new T3.BoxGeometry(w - 0.2, 0.1, 0.62), mat(col("gold"), { r: 0.35, m: 0.6 }))); base.position.set(0, 0.06, 0);
  g.add(seat, b, cush, base); group.add(g);
}
function candles(group: T3.Object3D, x: number, z: number, n: number, light: boolean) {
  for (let i = 0; i < n; i++) {
    const h = 0.25 + rnd() * 0.35, cx = x + (i - n / 2) * 0.16, cz = z + (rnd() - 0.5) * 0.15;
    const cand = shadowy(new T3.Mesh(new T3.CylinderGeometry(0.045, 0.045, h, 16), mat(col("white"), { r: 0.6 }))); cand.position.set(cx, h / 2, cz); group.add(cand);
    const fl = new T3.Mesh(new T3.SphereGeometry(0.022, 10, 8), mat(0xffd27a, { e: 0xffb347, ei: 2.2 })); fl.scale.y = 1.8; fl.position.set(cx, h + 0.04, cz); group.add(fl);
    if (light && i % 2 === 0) { const pl = new T3.PointLight(0xffb560, 0.35 * LIGHT_UNITS, 1.6, 1); pl.position.set(cx, h + 0.1, cz); group.add(pl); }
  }
}
const mirror = () => new T3.MeshStandardMaterial({ color: 0xcfd9dc, roughness: 0.15, metalness: 0.2, emissive: 0x8a9599, emissiveIntensity: 0.25 });
function backdrop(group: T3.Object3D, tags: string[], color: StudioColour, W: number) {
  const c = col(color), m = mat(c, { r: 0.8 });
  if (has(tags, "arches")) {
    const add = (w: number, h: number, x: number, z: number) => {
      const sh = archShape(w, h); const inner = archShape(w * 0.72, h - w * 0.14); sh.holes.push(new T3.Path(inner.getPoints(40).map(v => new T3.Vector2(v.x, v.y + w * 0.07))));
      const ms = shadowy(new T3.Mesh(extrude(sh, 0.1, 0.02), m)); ms.position.set(x, 0, z); group.add(ms);
      const panel = shadowy(new T3.Mesh(extrude(archShape(w * 0.72, h - w * 0.14), 0.04, 0.01), mat(c.clone().offsetHSL(0, 0, -0.06), { r: 0.9 }))); panel.position.set(x, w * 0.07, z - 0.06); group.add(panel);
    };
    add(1.9, 3.3, 0, -1.1); add(1.3, 2.5, -1.75, -1); add(1.3, 2.5, 1.75, -1);
  } else if (has(tags, "wave")) {
    ([[W, 2.7, 0.28, 2.5, -1.25, 0], [W * 0.78, 3.1, 0.22, 3, -1.15, -0.04], [W * 0.52, 3.4, 0.16, 2, -1.05, 0.05]] as number[][]).forEach(([w, h, a, n, z, l]) => {
      const ms = shadowy(new T3.Mesh(extrude(waveShape(w, h, a, n), 0.06, 0.015), mat(c.clone().offsetHSL(0, 0, l), { r: 0.85 }))); ms.position.set(0, 0, z); group.add(ms);
    });
  } else if (has(tags, "drapes")) {
    const g = new T3.PlaneGeometry(W, 3.2, 120, 1), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, Math.sin(x * 9) * 0.07 + Math.sin(x * 23) * 0.02); }
    g.computeVertexNormals(); const dm = mat(c, { r: 0.95 }); dm.side = T3.DoubleSide;
    const d = shadowy(new T3.Mesh(g, dm), false, true); d.position.set(0, 1.6, -1.2); group.add(d);
    const rod = new T3.Mesh(new T3.CylinderGeometry(0.03, 0.03, W + 0.2, 12), mat(col("gold"), { r: 0.3, m: 0.7 })); rod.rotation.z = Math.PI / 2; rod.position.set(0, 3.22, -1.15); group.add(rod);
  } else if (has(tags, "frames") || has(tags, "mirrors")) {
    const wall = shadowy(new T3.Mesh(new T3.BoxGeometry(W, 3, 0.08), m)); wall.position.set(0, 1.5, -1.25); group.add(wall);
    const frame = (w: number, h: number, x: number, y: number, z: number, ccol: T3.Color) => {
      const s = rounded(w, h, 0.02); const inner = rounded(w - 0.16, h - 0.16, 0.02); s.holes.push(new T3.Path(inner.getPoints(4).map(v => new T3.Vector2(v.x, v.y + 0.08))));
      const f = shadowy(new T3.Mesh(extrude(s, 0.06, 0.01), mat(ccol, { r: 0.5, m: 0.3 }))); f.position.set(x, y, z); group.add(f);
    };
    const fc = has(tags, "mirrors") ? col("gold") : col("wood");
    frame(1.4, 2.2, -0.35, 0, -1.05, fc); frame(1.1, 1.7, 0.6, 0, -0.95, fc);
    if (has(tags, "mirrors")) { const mir = new T3.Mesh(new T3.PlaneGeometry(1.24, 2.04), mirror()); mir.position.set(-0.35, 1.1, -1.0); group.add(mir); }
  } else {
    const wall = shadowy(new T3.Mesh(extrude(rounded(W, 2.8, 0.3), 0.08, 0.02), m)); wall.position.set(0, 0, -1.25); group.add(wall);
    const inset = new T3.Mesh(extrude(rounded(W * 0.62, 2.1, 0.25), 0.03, 0.01), mat(c.clone().offsetHSL(0, 0, -0.05), { r: 0.9 })); inset.position.set(0, 0.35, -1.15); group.add(inset);
  }
}

/* ---------- scenes ---------- */
function buildKosha(scene: T3.Scene, tags: string[], s: PieceLook): Info {
  const grand = has(tags, "grand") || has(tags, "stage"), W = grand ? 6.2 : 4.6;
  if (grand) {
    const st = shadowy(new T3.Mesh(new T3.BoxGeometry(W + 0.6, 0.22, 2.8), mat(col("white"), { r: 0.5 }))); st.position.set(0, 0.11, -0.1); scene.add(st);
    const step = shadowy(new T3.Mesh(new T3.BoxGeometry(2.2, 0.11, 0.4), mat(col("white"), { r: 0.5 }))); step.position.set(0, 0.055, 1.45); scene.add(step);
  }
  const lift = grand ? 0.22 : 0, g = new T3.Group(); g.position.y = lift; scene.add(g);
  backdrop(g, tags, "white", W);
  sofa(g, s.sofa, grand ? 2.3 : 2.05);
  const n = s.density === "full" ? 620 : s.density === "soft" ? 220 : 400, cl = s.flowers;
  const side = (x: number, k: number) => { flowerCluster(g, x, 0.42, -0.5, 0.7, 0.55, 0.45, Math.round(n * k), cl); flowerCluster(g, x * 0.92, 0.95, -0.85, 0.45, 0.35, 0.25, Math.round(n * k * 0.45), cl); };
  const L = -(W / 2 - 0.65), R = W / 2 - 0.65;
  side(L, 0.6); side(R, 0.6);
  if (has(tags, "lush")) flowerCluster(g, 0, 0.25, 0.35, W * 0.38, 0.12, 0.18, Math.round(n * 0.35), cl);
  if (has(tags, "candles") || s.light === "dim") { candles(g, R - 0.2, 0.25, 5, true); candles(g, L + 0.2, 0.25, 4, true); }
  return { look: new T3.Vector3(0, 1.25 + lift, -0.6), dist: grand ? 10.5 : 8.6, hgt: 1.9 };
}
function buildEntrance(scene: T3.Scene, tags: string[], s: PieceLook): Info {
  const g = new T3.Group(); scene.add(g); const c = col(s.back); const arched = has(tags, "arches") || has(tags, "mirrors");
  const p = shadowy(new T3.Mesh(extrude(arched ? archShape(1.2, 2.5) : rounded(1.3, 2.3, 0.08), 0.08, 0.02), mat(c, { r: 0.75 }))); p.position.set(0.2, 0, -0.6); g.add(p);
  if (has(tags, "mirrors")) { const mir = new T3.Mesh(new T3.ShapeGeometry(archShape(0.95, 2.25), 32), mirror()); mir.position.set(0.2, 0.12, -0.5); g.add(mir); }
  const p2 = shadowy(new T3.Mesh(extrude(has(tags, "arches") ? archShape(0.8, 1.9) : rounded(0.9, 1.7, 0.06), 0.06, 0.015), mat(c.clone().offsetHSL(0, 0, -0.06), { r: 0.8 }))); p2.position.set(-0.85, 0, -0.75); g.add(p2);
  if (has(tags, "calligraphy")) {
    const sign = new T3.Mesh(new T3.BoxGeometry(0.6, 0.8, 0.03), mat(col("white"), { r: 0.6 })); sign.position.set(-0.85, 1.0, -0.68); g.add(sign);
    const ink = new T3.Mesh(new T3.TorusGeometry(0.16, 0.015, 8, 40, Math.PI * 1.4), mat(col("gold"), { r: 0.3, m: 0.6 })); ink.position.set(-0.85, 1.05, -0.66); g.add(ink);
  }
  ([[0.95, 0.55], [-0.25, 0.35]] as number[][]).forEach(([x, h]) => {
    const ped = shadowy(new T3.Mesh(new T3.CylinderGeometry(0.18, 0.18, h, 32), mat(col("white"), { r: 0.5 }))); ped.position.set(x, h / 2, -0.2); g.add(ped);
    const vase = shadowy(new T3.Mesh(new T3.CylinderGeometry(0.09, 0.06, 0.25, 24), mat(col("gold"), { r: 0.35, m: 0.5 }))); vase.position.set(x, h + 0.12, -0.2); g.add(vase);
    flowerCluster(g, x, h + 0.38, -0.2, 0.26, 0.2, 0.22, s.density === "full" ? 220 : s.density === "soft" ? 80 : 130, s.flowers);
  });
  const n = s.density === "full" ? 480 : s.density === "soft" ? 160 : 300;
  flowerCluster(g, 0.9, 0.2, -0.35, 0.5, 0.25, 0.35, n, s.flowers);
  flowerCluster(g, -1.1, 0.2, -0.4, 0.45, 0.25, 0.3, Math.round(n * 0.8), s.flowers);
  if (has(tags, "candles") || s.light === "dim") candles(g, 0.2, 0.15, 5, true);
  return { look: new T3.Vector3(0, 1.1, -0.45), dist: 6.2, hgt: 1.4 };
}
function buildTable(scene: T3.Scene, tags: string[], s: PieceLook): Info {
  const g = new T3.Group(); scene.add(g); backdrop(g, tags, "white", 3.4);
  const top = col(s.top);
  const tbl = shadowy(new T3.Mesh(extrude(rounded(2.0, 0.1, 0.04), 0.6, 0.02), mat(top, { r: 0.55 }))); tbl.position.set(0, 0.9, -0.35); g.add(tbl);
  if (has(tags, "arches") || has(tags, "wave")) { [-0.75, 0.75].forEach(x => { const leg = shadowy(new T3.Mesh(new T3.CylinderGeometry(0.16, 0.2, 0.9, 32), mat(top, { r: 0.55 }))); leg.position.set(x, 0.45, -0.05); g.add(leg); }); }
  else { const body = shadowy(new T3.Mesh(new T3.BoxGeometry(1.9, 0.88, 0.5), mat(top.clone().offsetHSL(0, 0, -0.03), { r: 0.6 }))); body.position.set(0, 0.44, -0.05); g.add(body); }
  ([[-0.6, 0.42], [0.55, 0.3]] as number[][]).forEach(([x, h]) => {
    const vase = shadowy(new T3.Mesh(new T3.CylinderGeometry(0.08, 0.06, h, 24), mat(col("white"), { r: 0.15, t: 0.85 }))); vase.position.set(x, 1.0 + h / 2, -0.05); g.add(vase);
    flowerCluster(g, x, 1.05 + h + 0.1, -0.05, 0.22, 0.18, 0.2, s.density === "full" ? 220 : s.density === "soft" ? 90 : 150, s.flowers);
  });
  if (has(tags, "calligraphy")) { const sign = new T3.Mesh(new T3.BoxGeometry(0.5, 0.65, 0.03), mat(col("white"), { r: 0.6 })); sign.position.set(0.05, 1.3, -0.42); sign.rotation.x = -0.12; g.add(sign); }
  const book = shadowy(new T3.Mesh(new T3.BoxGeometry(0.32, 0.03, 0.24), mat(col("beige"), { r: 0.8 }))); book.position.set(0.05, 1.0, 0.05); g.add(book);
  if (has(tags, "candles") || has(tags, "lighting") || s.light === "dim") {
    for (let i = 0; i < 3; i++) {
      const h = 0.18 + i * 0.07; const c = shadowy(new T3.Mesh(new T3.CylinderGeometry(0.035, 0.035, h, 12), mat(col("white")))); c.position.set(0.25 + i * 0.1, 1.0 + h / 2, -0.15); g.add(c);
      const f = new T3.Mesh(new T3.SphereGeometry(0.018, 8, 6), mat(0xffd27a, { e: 0xffb347, ei: 2.2 })); f.scale.y = 1.8; f.position.set(0.25 + i * 0.1, 1.0 + h + 0.03, -0.15); g.add(f);
    }
  }
  flowerCluster(g, -0.95, 0.12, 0.1, 0.38, 0.16, 0.26, s.density === "full" ? 260 : s.density === "soft" ? 80 : 140, s.flowers);
  return { look: new T3.Vector3(0, 1.25, -0.45), dist: 6.4, hgt: 1.3 };
}

/* ---------- renderer: one for the whole session ---------- */
let R: T3.WebGLRenderer | null | undefined;
function renderer() {
  if (R !== undefined) return R;
  try {
    const r = new T3.WebGLRenderer({ antialias: true, alpha: false });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.shadowMap.enabled = true; r.shadowMap.type = T3.PCFSoftShadowMap;
    r.outputColorSpace = T3.SRGBColorSpace; r.toneMapping = T3.ACESFilmicToneMapping; r.toneMappingExposure = 0.92; R = r;
  } catch { R = null; }
  return R;
}
function makeScene(kind: PieceKind, tags: string[], s: PieceLook) {
  seed = 7; // the same choices always draw the same flowers
  const sc = new T3.Scene(); sc.background = new T3.Color(0xe6ded0); sc.fog = new T3.Fog(0xe6ded0, 14, 26);
  const warm = s.light === "white" ? 0xffffff : s.light === "dim" ? 0xffc890 : 0xffe2bd;
  sc.add(new T3.HemisphereLight(0xfff6e8, 0xb8a990, (s.light === "dim" ? 0.28 : 0.5) * LIGHT_UNITS));
  const key = new T3.DirectionalLight(warm, (s.light === "dim" ? 0.7 : 1.55) * LIGHT_UNITS); key.position.set(-3, 6, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -5; key.shadow.camera.right = 5; key.shadow.camera.top = 5; key.shadow.camera.bottom = -2; key.shadow.radius = 4; key.shadow.bias = -0.0005; sc.add(key);
  key.shadow.autoUpdate = false; key.shadow.needsUpdate = true; // the piece does not move: its shadow is drawn once per build
  const fill = new T3.DirectionalLight(0xfff3e0, 0.22 * LIGHT_UNITS); fill.position.set(4, 3, 3); sc.add(fill);
  const floor = new T3.Mesh(new T3.CircleGeometry(9, 64), mat(new T3.Color(0xd9cdb9), { r: 0.95 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  const info = kind === "entrance" ? buildEntrance(sc, tags, s) : kind === "table" ? buildTable(sc, tags, s) : buildKosha(sc, tags, s);
  if (has(tags, "lighting") && kind === "kosha") { const sp = new T3.SpotLight(0xfff0d8, 0.9 * LIGHT_UNITS, 12, 0.5, 0.6, 0); sp.position.set(0, 5.5, 2.5); sp.target.position.copy(info.look); sc.add(sp, sp.target); }
  return { sc, info };
}
function clear(sc: T3.Scene) {
  sc.traverse(o => { const m = o as T3.Mesh; m.geometry?.dispose(); const mt = m.material as T3.Material | T3.Material[] | undefined; if (Array.isArray(mt)) mt.forEach(x => x.dispose()); else mt?.dispose(); if ((o as T3.InstancedMesh).isInstancedMesh) (o as T3.InstancedMesh).dispose(); });
}

export const ok = () => !!renderer();
export interface PieceView { update: (kind: PieceKind, tags: string[], look: PieceLook) => void; dispose: () => void }

/** Mounts the live view into `host`. It draws only when something changed, while dragging, or during the gentle idle sway. */
export function mount(host: HTMLElement, kind: PieceKind, tags: string[], look: PieceLook, still = false): PieceView | null {
  const r = renderer(); if (!r) return null;
  const canvas = r.domElement;
  let sig = JSON.stringify([kind, tags, look]), built = makeScene(kind, tags, look), az = 0, drag: { x: number; a: number } | null = null, alive = true, idle = !still, raf = 0, dirty = true;
  const t0 = performance.now(); const cam = new T3.PerspectiveCamera(30, 1, 0.1, 80);
  const size = () => { const w = host.clientWidth || 600, h = host.clientHeight || 360; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; };
  const place = () => {
    const a = az + (idle ? Math.sin((performance.now() - t0) / 2600) * 0.12 : 0);
    // a tall, narrow stage (phones) steps back so the whole piece stays in view
    const d = built.info.dist * Math.max(1, 1.15 / Math.max(0.6, cam.aspect) * 1.25);
    cam.position.set(Math.sin(a) * d, built.info.look.y + built.info.hgt, Math.cos(a) * d); cam.lookAt(built.info.look);
  };
  // The idle sway draws at most 30 times a second, and stops by itself on a device that draws slowly.
  let lastDraw = 0, slow = 0, counted = 0;
  const loop = (now: number) => {
    if (!alive) return;
    if (dirty || (idle && now - lastDraw > 33)) {
      const t = performance.now(); place(); r.render(built.sc, cam); dirty = false; lastDraw = now;
      if (idle && counted < 8) { counted++; if (performance.now() - t > 40) slow++; if (counted === 8 && slow >= 5) idle = false; }
    }
    raf = requestAnimationFrame(loop);
  };
  host.appendChild(canvas); size();
  canvas.onpointerdown = e => { drag = { x: e.clientX, a: az }; idle = false; try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } };
  canvas.onpointermove = e => { if (drag) { az = Math.max(-0.75, Math.min(0.75, drag.a - (e.clientX - drag.x) / 260)); dirty = true; } };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  const ro = "ResizeObserver" in window ? new ResizeObserver(size) : null; ro?.observe(host);
  raf = requestAnimationFrame(loop);
  return {
    update(kind2, tags2, look2) { const next = JSON.stringify([kind2, tags2, look2]); if (next === sig) return; sig = next; clear(built.sc); built = makeScene(kind2, tags2, look2); dirty = true; },
    dispose() { alive = false; cancelAnimationFrame(raf); ro?.disconnect(); clear(built.sc); canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null; canvas.remove(); r.renderLists.dispose(); },
  };
}
