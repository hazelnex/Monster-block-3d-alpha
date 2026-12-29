import * as THREE from 'three';
import { MONSTER_PALETTES } from './palette';
import { buildSmoothSlimeGeometry } from './slime3dContour';
import { Cell, CutEdgeMarker, MonsterColorId, MonsterThemeId } from './types';

export interface ThemeSharedMaterials {
  leafMat: THREE.MeshStandardMaterial;
  stemMat: THREE.MeshStandardMaterial;
  seedMat: THREE.MeshStandardMaterial;
  cherryMat: THREE.MeshPhysicalMaterial;
  icingMats: THREE.MeshStandardMaterial[];
  sprinkleMats: THREE.MeshStandardMaterial[];
  starfishMat: THREE.MeshStandardMaterial;
  innerEarPinkMat: THREE.MeshStandardMaterial;
  noseDarkMat: THREE.MeshStandardMaterial;
  tongueMat: THREE.MeshStandardMaterial;
  snoutCreamMat: THREE.MeshStandardMaterial;
  bubbleMat: THREE.MeshBasicMaterial;
  grassTopMat: THREE.MeshStandardMaterial;
  dirtSideMat: THREE.MeshStandardMaterial;
  // New materials for 30 extra meme/animal/sweet themes
  stoneDarkMat: THREE.MeshStandardMaterial;
  woodBarkMat: THREE.MeshStandardMaterial;
  mushroomRedMat: THREE.MeshStandardMaterial;
  mushroomDotMat: THREE.MeshStandardMaterial;
  glassesBlackMat: THREE.MeshStandardMaterial;
  tieRedMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  sambalRedMat: THREE.MeshStandardMaterial;
  caramelMat: THREE.MeshStandardMaterial;
  bobaDarkMat: THREE.MeshStandardMaterial;
  strawMat: THREE.MeshStandardMaterial;
  visorBlueMat: THREE.MeshPhysicalMaterial;
  beakOrangeMat: THREE.MeshStandardMaterial;
  limeGreenMat: THREE.MeshStandardMaterial;
  shrekGreenMat: THREE.MeshStandardMaterial;
  bananaYellowMat: THREE.MeshStandardMaterial;
  honeyGoldMat: THREE.MeshStandardMaterial;
  toastedMat: THREE.MeshStandardMaterial;
  macaronCreamMat: THREE.MeshStandardMaterial;
  shortsGreenMat: THREE.MeshStandardMaterial;
  whiteMat: THREE.MeshStandardMaterial;
  bowRedMat: THREE.MeshStandardMaterial;
  orangeStripeMat: THREE.MeshStandardMaterial;
}

export function createThemeSharedMaterials(
  grassTex: THREE.CanvasTexture,
  dirtTex: THREE.CanvasTexture
): ThemeSharedMaterials {
  return {
    leafMat: new THREE.MeshStandardMaterial({ color: '#3aa83e', roughness: 0.38, metalness: 0.02 }),
    stemMat: new THREE.MeshStandardMaterial({ color: '#6b4220', roughness: 0.72, metalness: 0.0 }),
    seedMat: new THREE.MeshStandardMaterial({ color: '#ffe87c', roughness: 0.4, metalness: 0.0 }),
    cherryMat: new THREE.MeshPhysicalMaterial({ color: '#d91f3b', roughness: 0.08, clearcoat: 1.0 }),
    icingMats: [
      new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.32 }),
      new THREE.MeshStandardMaterial({ color: '#ffd3e1', roughness: 0.3 }),
      new THREE.MeshStandardMaterial({ color: '#5c341d', roughness: 0.35 }),
    ],
    sprinkleMats: [
      new THREE.MeshStandardMaterial({ color: '#ff5d8f', roughness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: '#4cc9f0', roughness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: '#72ef78', roughness: 0.25 }),
    ],
    starfishMat: new THREE.MeshStandardMaterial({ color: '#ff8a47', roughness: 0.42 }),
    innerEarPinkMat: new THREE.MeshStandardMaterial({ color: '#ffadc4', roughness: 0.45 }),
    noseDarkMat: new THREE.MeshStandardMaterial({ color: '#241815', roughness: 0.18 }),
    tongueMat: new THREE.MeshStandardMaterial({ color: '#ff698e', roughness: 0.3 }),
    snoutCreamMat: new THREE.MeshStandardMaterial({ color: '#fff0d8', roughness: 0.45 }),
    bubbleMat: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.62 }),
    grassTopMat: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.72 }),
    dirtSideMat: new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.85 }),
    stoneDarkMat: new THREE.MeshStandardMaterial({ color: '#59616b', roughness: 0.88 }),
    woodBarkMat: new THREE.MeshStandardMaterial({ color: '#8f5930', roughness: 0.8 }),
    mushroomRedMat: new THREE.MeshStandardMaterial({ color: '#d63344', roughness: 0.4 }),
    mushroomDotMat: new THREE.MeshStandardMaterial({ color: '#fff8ef', roughness: 0.5 }),
    glassesBlackMat: new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.15, metalness: 0.25 }),
    tieRedMat: new THREE.MeshStandardMaterial({ color: '#d12626', roughness: 0.42 }),
    goldMat: new THREE.MeshStandardMaterial({ color: '#f7c948', roughness: 0.22, metalness: 0.7 }),
    sambalRedMat: new THREE.MeshStandardMaterial({ color: '#cf2515', roughness: 0.28 }),
    caramelMat: new THREE.MeshPhysicalMaterial({ color: '#8a4814', roughness: 0.12, clearcoat: 0.9 }),
    bobaDarkMat: new THREE.MeshPhysicalMaterial({ color: '#2b1a14', roughness: 0.15, clearcoat: 0.9 }),
    strawMat: new THREE.MeshStandardMaterial({ color: '#ff7096', roughness: 0.32 }),
    visorBlueMat: new THREE.MeshPhysicalMaterial({ color: '#9ee6ff', roughness: 0.08, clearcoat: 1.0, metalness: 0.2 }),
    beakOrangeMat: new THREE.MeshStandardMaterial({ color: '#ff881a', roughness: 0.38 }),
    limeGreenMat: new THREE.MeshStandardMaterial({ color: '#78d437', roughness: 0.35 }),
    shrekGreenMat: new THREE.MeshStandardMaterial({ color: '#75a62b', roughness: 0.52 }),
    bananaYellowMat: new THREE.MeshStandardMaterial({ color: '#ffe452', roughness: 0.32 }),
    honeyGoldMat: new THREE.MeshStandardMaterial({ color: '#ffb82e', roughness: 0.28 }),
    toastedMat: new THREE.MeshStandardMaterial({ color: '#d99e62', roughness: 0.72 }),
    macaronCreamMat: new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.48 }),
    shortsGreenMat: new THREE.MeshStandardMaterial({ color: '#a5de3c', roughness: 0.52 }),
    whiteMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.32 }),
    bowRedMat: new THREE.MeshStandardMaterial({ color: '#ef3557', roughness: 0.32 }),
    orangeStripeMat: new THREE.MeshStandardMaterial({ color: '#cf6417', roughness: 0.48 }),
  };
}

function addCatEars(
  bodyGroup: THREE.Group,
  primaryMat: THREE.Material,
  innerMat: THREE.Material,
  fx: number,
  topY: number,
  fz: number,
  eyeGap: number
): void {
  const earGeo = new THREE.ConeGeometry(0.18, 0.32, 4);
  const innerGeo = new THREE.ConeGeometry(0.1, 0.2, 4);
  for (const side of [-1, 1] as const) {
    const eg = new THREE.Group();
    const outer = new THREE.Mesh(earGeo, primaryMat);
    outer.rotation.y = Math.PI / 4;
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.rotation.y = Math.PI / 4;
    inner.position.set(0, -0.02, 0.055);
    eg.add(outer, inner);
    eg.position.set(fx + side * (eyeGap + 0.08), topY + 0.08, fz - 0.28);
    eg.rotation.z = side * -0.28;
    eg.rotation.x = -0.25;
    bodyGroup.add(eg);
  }
}

function addSunglasses(
  bodyGroup: THREE.Group,
  mat: THREE.Material,
  fx: number,
  topY: number,
  fz: number,
  eyeGap: number
): void {
  const g = new THREE.Group();
  const lensGeo = new THREE.BoxGeometry(0.22, 0.06, 0.14);
  const l = new THREE.Mesh(lensGeo, mat);
  l.position.set(-eyeGap, 0, 0);
  const r = new THREE.Mesh(lensGeo, mat);
  r.position.set(eyeGap, 0, 0);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(eyeGap * 2, 0.032, 0.045), mat);
  g.add(l, r, bridge);
  g.position.set(fx, topY + 0.072, fz - 0.05);
  bodyGroup.add(g);
}

/**
 * Attach distinctive 3D accessories for all 40 monster themes directly to bodyGroup.
 */
export function attachThemeAccessories(
  bodyGroup: THREE.Group,
  theme: MonsterThemeId,
  variant: number,
  primaryColor: MonsterColorId,
  cells: Cell[],
  boundsW: number,
  boundsH: number,
  cellSize: number,
  blockHeight: number,
  fx: number,
  fz: number,
  eyeGap: number,
  seed: number,
  shared: ThemeSharedMaterials,
  primaryMat: THREE.Material,
  cutEdges?: CutEdgeMarker[]
): void {
  const topY = blockHeight;
  const pal = MONSTER_PALETTES[primaryColor];
  const darkColorMat = new THREE.MeshStandardMaterial({ color: pal.topDark, roughness: 0.35 });

  if (theme === 'strawberry') {
    const crown = new THREE.Group();
    crown.position.set(fx, topY + 0.03, fz - 0.34);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), shared.leafMat);
      leaf.rotation.x = Math.PI / 2;
      leaf.rotation.z = ang;
      leaf.position.set(Math.cos(ang) * 0.12, 0.02, Math.sin(ang) * 0.08);
      crown.add(leaf);
    }
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.18, 6), shared.stemMat);
    stem.position.set(0, 0.09, 0);
    stem.rotation.z = 0.25;
    crown.add(stem);
    bodyGroup.add(crown);

    const seedGeo = new THREE.SphereGeometry(0.036, 6, 5);
    cells.forEach((c, idx) => {
      const cx = (c.x - (boundsW - 1) / 2) * cellSize;
      const cz = (c.y - (boundsH - 1) / 2) * cellSize;
      const offsets: Array<[number, number]> = [[-0.28, -0.24], [0.29, -0.22], [-0.26, 0.26], [0.24, 0.28]];
      offsets.forEach(([ox, oz], k) => {
        if ((idx + k) % 2 === 0 && Math.hypot(cx + ox - fx, cz + oz - fz) > 0.32) {
          const s = new THREE.Mesh(seedGeo, shared.seedMat);
          s.scale.set(0.8, 0.45, 1.35);
          s.position.set(cx + ox, topY + 0.015, cz + oz);
          bodyGroup.add(s);
        }
      });
    });
    return;
  }

  if (theme === 'cat' || theme === 'cat_head') {
    addCatEars(bodyGroup, primaryMat, shared.innerEarPinkMat, fx, topY, fz, eyeGap);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.05, 3), shared.innerEarPinkMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(fx, topY + 0.032, fz + 0.02);
    bodyGroup.add(nose);
    const wGeo = new THREE.BoxGeometry(0.18, 0.014, 0.016);
    for (const side of [-1, 1] as const) {
      for (const tilt of [-0.18, 0.18]) {
        const w = new THREE.Mesh(wGeo, shared.noseDarkMat);
        w.position.set(fx + side * (eyeGap + 0.18), topY + 0.025, fz + 0.06 + tilt * 0.12);
        w.rotation.y = side * tilt;
        bodyGroup.add(w);
      }
    }
    return;
  }

  if (theme === 'orange_cat') {
    addCatEars(bodyGroup, primaryMat, shared.innerEarPinkMat, fx, topY, fz, eyeGap);
    for (let i = -1; i <= 1; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.024, 0.22), shared.orangeStripeMat);
      st.position.set(fx + i * 0.11, topY + 0.018, fz - 0.3);
      bodyGroup.add(st);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.045, 3), shared.innerEarPinkMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(fx, topY + 0.032, fz + 0.02);
    bodyGroup.add(nose);
    return;
  }

  if (theme === 'kitty_bow') {
    addCatEars(bodyGroup, shared.whiteMat, shared.innerEarPinkMat, fx, topY, fz, eyeGap);
    // Iconic cute red bow next to left ear!
    const bow = new THREE.Group();
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), shared.bowRedMat);
    const lLoop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), shared.bowRedMat);
    lLoop.scale.set(1.1, 0.72, 0.85);
    lLoop.position.set(-0.1, 0, 0);
    const rLoop = lLoop.clone();
    rLoop.position.set(0.1, 0, 0);
    bow.add(knot, lLoop, rLoop);
    bow.position.set(fx + eyeGap + 0.06, topY + 0.11, fz - 0.23);
    bow.rotation.z = -0.35;
    bodyGroup.add(bow);
    return;
  }

  if (theme === 'dog') {
    const earGeo = new THREE.CapsuleGeometry(0.11, 0.26, 6, 8);
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(earGeo, darkColorMat);
      ear.position.set(fx + side * (eyeGap + 0.26), topY - 0.05, fz - 0.12);
      ear.rotation.z = side * 0.65;
      ear.rotation.x = 0.28;
      bodyGroup.add(ear);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), shared.noseDarkMat);
    nose.scale.set(1.25, 0.72, 0.9);
    nose.position.set(fx, topY + 0.04, fz + 0.025);
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), shared.tongueMat);
    tongue.scale.set(1.0, 0.35, 1.35);
    tongue.position.set(fx + 0.03, topY + 0.022, fz + 0.19);
    bodyGroup.add(nose, tongue);
    return;
  }

  if (theme === 'animal' || theme === 'white_bunny') {
    if (theme === 'white_bunny' || variant === 1) {
      const earGeo = new THREE.CapsuleGeometry(0.095, 0.42, 6, 10);
      const innerGeo = new THREE.CapsuleGeometry(0.05, 0.28, 4, 8);
      for (const side of [-1, 1] as const) {
        const eg = new THREE.Group();
        const outer = new THREE.Mesh(earGeo, theme === 'white_bunny' ? shared.whiteMat : primaryMat);
        const inner = new THREE.Mesh(innerGeo, shared.innerEarPinkMat);
        inner.position.set(0, 0, 0.05);
        eg.add(outer, inner);
        eg.position.set(fx + side * (eyeGap * 0.85), topY + 0.18, fz - 0.28);
        eg.rotation.x = -0.58;
        eg.rotation.z = side * -0.18;
        bodyGroup.add(eg);
      }
      return;
    }
    const earGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const innerGeo = new THREE.SphereGeometry(0.08, 8, 6);
    for (const side of [-1, 1] as const) {
      const eg = new THREE.Group();
      const outer = new THREE.Mesh(earGeo, darkColorMat);
      outer.scale.set(1, 0.85, 0.65);
      const inner = new THREE.Mesh(innerGeo, shared.snoutCreamMat);
      inner.position.set(0, 0, 0.045);
      eg.add(outer, inner);
      eg.position.set(fx + side * (eyeGap + 0.14), topY + 0.06, fz - 0.26);
      bodyGroup.add(eg);
    }
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), shared.snoutCreamMat);
    snout.scale.set(1.25, 0.42, 0.9);
    snout.position.set(fx, topY + 0.015, fz + 0.04);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), shared.noseDarkMat);
    nose.position.set(fx, topY + 0.045, fz + 0.03);
    bodyGroup.add(snout, nose);
    return;
  }

  if (theme === 'sun_bear') {
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), primaryMat);
      ear.scale.set(1, 0.85, 0.65);
      ear.position.set(fx + side * (eyeGap + 0.15), topY + 0.06, fz - 0.28);
      bodyGroup.add(ear);
    }
    // Golden crescent honey chest mark pushed neatly below mouth
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.03, 6, 12, Math.PI), shared.honeyGoldMat);
    crescent.rotation.x = Math.PI / 2;
    crescent.position.set(fx, topY + 0.018, fz + 0.34);
    bodyGroup.add(crescent);
    return;
  }

  if (theme === 'hamster') {
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), shared.innerEarPinkMat);
      ear.position.set(fx + side * (eyeGap + 0.13), topY + 0.05, fz - 0.28);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 8), shared.snoutCreamMat);
      cheek.scale.set(1.05, 0.5, 0.8);
      cheek.position.set(fx + side * (eyeGap + 0.18), topY + 0.014, fz + 0.08);
      bodyGroup.add(ear, cheek);
    }
    const seed = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), shared.seedMat);
    seed.scale.set(0.65, 0.42, 1.25);
    seed.position.set(fx, topY + 0.025, fz + 0.35);
    bodyGroup.add(seed);
    return;
  }

  if (theme === 'chick') {
    // Little head tuft + cute orange beak
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 5), shared.bananaYellowMat);
    tuft.position.set(fx, topY + 0.1, fz - 0.28);
    tuft.rotation.x = -0.35;
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 4), shared.beakOrangeMat);
    beak.rotation.x = Math.PI / 2;
    beak.rotation.y = Math.PI / 4;
    beak.position.set(fx, topY + 0.038, fz + 0.04);
    bodyGroup.add(tuft, beak);
    return;
  }

  if (theme === 'stone') {
    // Moai heavy brow + sculpted nose slab!
    const brow = new THREE.Mesh(new THREE.BoxGeometry(eyeGap * 2.5 + 0.22, 0.11, 0.14), shared.stoneDarkMat);
    brow.position.set(fx, topY + 0.045, fz - 0.22);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.34), shared.stoneDarkMat);
    nose.position.set(fx, topY + 0.055, fz + 0.02);
    nose.rotation.x = -0.22;
    bodyGroup.add(brow, nose);
    return;
  }

  if (theme === 'tung_sahur') {
    // Wooden bat beside body + bark stripes
    const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.028, 0.72, 8), shared.woodBarkMat);
    bat.rotation.z = -0.75;
    bat.rotation.x = Math.PI / 2;
    bat.position.set(fx + eyeGap + 0.34, topY * 0.6, fz + 0.1);
    bodyGroup.add(bat);
    for (let i = -1; i <= 1; i++) {
      const grain = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.015, 0.45), shared.stemMat);
      grain.position.set(fx + i * 0.22, topY + 0.012, fz - 0.12);
      bodyGroup.add(grain);
    }
    return;
  }

  if (theme === 'baby_head') {
    // Cute baby swirl hair tuft + tiny blue pacifier positioned clear below the mouth
    const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.024, 6, 12, Math.PI * 1.4), shared.stemMat);
    swirl.position.set(fx, topY + 0.075, fz - 0.36);
    const paciRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.015, 6, 10), shared.visorBlueMat);
    paciRing.rotation.x = Math.PI / 2;
    paciRing.position.set(fx + 0.14, topY + 0.032, fz + 0.34);
    bodyGroup.add(swirl, paciRing);
    return;
  }

  if (theme === 'smurf_cat') {
    addCatEars(bodyGroup, primaryMat, shared.innerEarPinkMat, fx, topY, fz, eyeGap);
    // Iconic red mushroom cap hat!
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      shared.mushroomRedMat
    );
    cap.position.set(fx, topY + 0.08, fz - 0.22);
    cap.scale.set(1.2, 0.72, 1.0);
    for (const [dx, dz] of [[-0.14, 0.06], [0.15, -0.05], [0, 0.12]]) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), shared.mushroomDotMat);
      dot.position.set(fx + dx, topY + 0.22, fz - 0.22 + dz);
      bodyGroup.add(dot);
    }
    bodyGroup.add(cap);
    return;
  }

  if (theme === 'banana_cat') {
    addCatEars(bodyGroup, shared.whiteMat, shared.innerEarPinkMat, fx, topY, fz, eyeGap);
    // Curved banana peel collar flaps!
    for (const side of [-1, 1] as const) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.36), shared.bananaYellowMat);
      flap.position.set(fx + side * (eyeGap + 0.22), topY + 0.04, fz - 0.04);
      flap.rotation.z = side * -0.42;
      bodyGroup.add(flap);
    }
    return;
  }

  if (theme === 'sigma_head') {
    addSunglasses(bodyGroup, shared.glassesBlackMat, fx, topY, fz, eyeGap);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(eyeGap * 2.0, 0.04, 0.09), shared.stoneDarkMat);
    jaw.position.set(fx, topY + 0.016, fz + 0.34);
    bodyGroup.add(jaw);
    return;
  }

  if (theme === 'ceo_monkey') {
    // Round monkey ears + red CEO tie pushed cleanly below mouth + gold monocle
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), shared.snoutCreamMat);
      ear.position.set(fx + side * (eyeGap + 0.2), topY + 0.04, fz - 0.18);
      bodyGroup.add(ear);
    }
    const tie = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 4), shared.tieRedMat);
    tie.rotation.x = Math.PI / 2;
    tie.position.set(fx, topY + 0.025, fz + 0.35);
    const monocle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 6, 14), shared.goldMat);
    monocle.rotation.x = Math.PI / 2;
    monocle.position.set(fx + eyeGap, topY + 0.055, fz - 0.04);
    bodyGroup.add(tie, monocle);
    return;
  }

  if (theme === 'capybara') {
    // Signature chill yuzu orange balanced on head!
    const yuzu = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), shared.beakOrangeMat);
    yuzu.position.set(fx, topY + 0.14, fz - 0.22);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), shared.leafMat);
    leaf.scale.set(1.3, 0.35, 0.7);
    leaf.position.set(fx + 0.08, topY + 0.26, fz - 0.22);
    bodyGroup.add(yuzu, leaf);
    return;
  }

  if (theme === 'fried_fish') {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.3, 4), shared.toastedMat);
    tail.rotation.z = Math.PI / 2;
    tail.scale.set(1, 1, 0.45);
    tail.position.set(fx - eyeGap - 0.36, topY * 0.58, fz);
    const lime = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.045, 10), shared.limeGreenMat);
    lime.position.set(fx + 0.22, topY + 0.032, fz - 0.26);
    bodyGroup.add(tail, lime);
    return;
  }

  if (theme === 'ayam_geprek') {
    // Fiery red sambal dollops + basil leaf
    for (const [dx, dz] of [[-0.22, -0.24], [0.18, -0.26], [0.02, -0.32]]) {
      const sambal = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), shared.sambalRedMat);
      sambal.scale.set(1.1, 0.48, 0.9);
      sambal.position.set(fx + dx, topY + 0.032, fz + dz);
      bodyGroup.add(sambal);
    }
    const basil = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), shared.leafMat);
    basil.scale.set(1.3, 0.3, 0.75);
    basil.position.set(fx + 0.26, topY + 0.055, fz - 0.18);
    bodyGroup.add(basil);
    return;
  }

  if (theme === 'patrick') {
    // Iconic lime-green floral swim trunks wrapped cleanly around the LOWER waist/front wall
    // (never floating over the top face/mouth!) + subtle purple flower dots!
    const skirtGeo = buildSmoothSlimeGeometry(cells, boundsW, boundsH, cellSize, topY * 0.26, {
      cornerRadius: 0.22,
      bevelSize: 0.018,
      bevelThickness: 0.016,
      bevelSegments: 2,
      inset: 0.018,
      cutEdges,
      cutPlaneInset: 0.088,
    });
    const shortsSkirt = new THREE.Mesh(skirtGeo, shared.shortsGreenMat);
    shortsSkirt.position.y = topY * 0.03;
    bodyGroup.add(shortsSkirt);

    // Subtle tiny purple hibiscus dots on the lower front hem
    const flowerMat = new THREE.MeshStandardMaterial({ color: '#9c4ed9', roughness: 0.45 });
    const frontRowY = Math.max(...cells.map((c) => c.y));
    const frontCells = cells.filter((c) => c.y === frontRowY);
    frontCells.forEach((fc, idx) => {
      if (idx % 2 !== 0 && frontCells.length > 2) return;
      const dx = (fc.x - (boundsW - 1) / 2) * cellSize;
      const dz = (fc.y - (boundsH - 1) / 2) * cellSize + cellSize * 0.5;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), flowerMat);
      dot.scale.set(1.2, 0.85, 0.35);
      dot.position.set(dx, topY * 0.16, dz);
      bodyGroup.add(dot);
    });
    return;
  }

  if (theme === 'shrek') {
    // Iconic trumpet ogre ears!
    for (const side of [-1, 1] as const) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.035, 0.3, 8), shared.shrekGreenMat);
      ear.rotation.z = side * -1.05;
      ear.position.set(fx + side * (eyeGap + 0.26), topY + 0.12, fz - 0.24);
      bodyGroup.add(ear);
    }
    return;
  }

  if (theme === 'among_us') {
    // Glossy cyan visor frame tucked subtly on brow + backpack so eyes & crying tears shine clearly!
    const visorFrame = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 6, 16), shared.visorBlueMat);
    visorFrame.rotation.x = Math.PI / 2;
    visorFrame.scale.set(1.65, 0.82, 1.0);
    visorFrame.position.set(fx, topY + 0.042, fz - 0.06);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.42), darkColorMat);
    pack.position.set(fx - eyeGap - 0.42, topY * 0.54, fz);
    bodyGroup.add(visorFrame, pack);
    return;
  }

  if (theme === 'sigma_duck') {
    addSunglasses(bodyGroup, shared.glassesBlackMat, fx, topY, fz, eyeGap);
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.11), shared.beakOrangeMat);
    bill.position.set(fx, topY + 0.032, fz + 0.05);
    bodyGroup.add(bill);
    return;
  }

  if (theme === 'pudding') {
    // Glossy dark caramel crown glaze!
    const caramel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.075, 14), shared.caramelMat);
    caramel.position.set(fx, topY + 0.025, fz - 0.16);
    bodyGroup.add(caramel);
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), shared.cherryMat);
    cherry.position.set(fx, topY + 0.13, fz - 0.22);
    bodyGroup.add(cherry);
    return;
  }

  if (theme === 'mochi') {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), shared.leafMat);
    leaf.scale.set(1.4, 0.3, 0.72);
    leaf.position.set(fx + 0.08, topY + 0.07, fz - 0.26);
    leaf.rotation.y = 0.4;
    bodyGroup.add(leaf);
    return;
  }

  if (theme === 'strawberry_milk') {
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.48, 8), shared.strawMat);
    straw.position.set(fx + 0.24, topY + 0.22, fz - 0.22);
    straw.rotation.z = -0.32;
    bodyGroup.add(straw);
    return;
  }

  if (theme === 'peach') {
    for (const side of [-1, 1] as const) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), shared.leafMat);
      leaf.scale.set(1.35, 0.3, 0.65);
      leaf.position.set(fx + side * 0.13, topY + 0.08, fz - 0.28);
      leaf.rotation.y = side * -0.45;
      bodyGroup.add(leaf);
    }
    return;
  }

  if (theme === 'bubble_tea') {
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.54, 8), shared.bobaDarkMat);
    straw.position.set(fx + 0.22, topY + 0.24, fz - 0.2);
    straw.rotation.z = -0.25;
    bodyGroup.add(straw);
    for (const [dx, dz] of [[-0.26, 0.24], [0, 0.32], [0.24, 0.25]]) {
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), shared.bobaDarkMat);
      pearl.position.set(fx + dx, topY * 0.38, fz + dz);
      bodyGroup.add(pearl);
    }
    return;
  }

  if (theme === 'marshmallow') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.055, 12), shared.toastedMat);
    cap.position.set(fx, topY + 0.015, fz - 0.16);
    bodyGroup.add(cap);
    return;
  }

  if (theme === 'cupcake') {
    const swirl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.32, 10), shared.whiteMat);
    swirl.position.set(fx, topY + 0.14, fz - 0.24);
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), shared.cherryMat);
    cherry.position.set(fx, topY + 0.32, fz - 0.24);
    bodyGroup.add(swirl, cherry);
    return;
  }

  if (theme === 'macaron') {
    const cream = new THREE.Mesh(
      buildSmoothSlimeGeometry(cells, boundsW, boundsH, cellSize, 0.12, {
        cornerRadius: 0.24,
        bevelSize: 0.02,
        bevelThickness: 0.015,
        bevelSegments: 2,
        inset: 0.08,
        cutEdges,
        cutPlaneInset: 0.095,
      }),
      shared.macaronCreamMat
    );
    cream.position.y = topY * 0.44;
    bodyGroup.add(cream);
    return;
  }

  if (theme === 'dessert' || theme === 'pink_donut') {
    const icingMat = theme === 'pink_donut' ? shared.icingMats[1] : shared.icingMats[variant % shared.icingMats.length];
    const icingGeo = buildSmoothSlimeGeometry(cells, boundsW, boundsH, cellSize, 0.065, {
      cornerRadius: 0.26,
      bevelSize: 0.028,
      bevelThickness: 0.02,
      bevelSegments: 2,
      inset: 0.13,
      cutEdges,
      cutPlaneInset: 0.11,
    });
    const glaze = new THREE.Mesh(icingGeo, icingMat);
    glaze.position.y = topY - 0.028;
    bodyGroup.add(glaze);

    const sprGeo = new THREE.CapsuleGeometry(0.022, 0.09, 4, 6);
    cells.forEach((c, idx) => {
      const cx = (c.x - (boundsW - 1) / 2) * cellSize;
      const cz = (c.y - (boundsH - 1) / 2) * cellSize;
      for (let k = 0; k < 3; k++) {
        const sp = new THREE.Mesh(sprGeo, shared.sprinkleMats[(idx + k) % shared.sprinkleMats.length]);
        sp.rotation.x = Math.PI / 2;
        sp.rotation.z = (idx * 1.1 + k * 2.1 + seed * 0.1) % Math.PI;
        const ox = Math.cos(k * 2.1 + idx) * 0.24;
        const oz = Math.sin(k * 2.3 + idx) * 0.23;
        if (Math.hypot(cx + ox - fx, cz + oz - fz) > 0.29) {
          sp.position.set(cx + ox, topY + 0.044, cz + oz);
          bodyGroup.add(sp);
        }
      }
    });
    if (theme === 'dessert') {
      const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), shared.cherryMat);
      cherry.position.set(fx + 0.22, topY + 0.12, fz - 0.3);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.16, 6), shared.stemMat);
      stem.position.set(fx + 0.26, topY + 0.24, fz - 0.3);
      stem.rotation.z = -0.35;
      bodyGroup.add(cherry, stem);
    }
    return;
  }

  if (theme === 'ocean') {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 4), darkColorMat);
    fin.scale.set(0.42, 1, 1.1);
    fin.position.set(fx, topY + 0.11, fz - 0.36);
    fin.rotation.x = -0.45;
    bodyGroup.add(fin);

    const first = cells[0];
    const sx = (first.x - (boundsW - 1) / 2) * cellSize - 0.24;
    const sz = (first.y - (boundsH - 1) / 2) * cellSize + 0.22;
    const star = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.14, 5), shared.starfishMat);
      arm.rotation.x = Math.PI / 2;
      arm.rotation.z = a;
      arm.position.set(Math.cos(a) * 0.055, 0.02, Math.sin(a) * 0.055);
      star.add(arm);
    }
    star.position.set(sx, topY + 0.015, sz);
    bodyGroup.add(star);
    return;
  }

  if (theme === 'fruit') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.22, 6), shared.stemMat);
    stem.position.set(fx, topY + 0.1, fz - 0.32);
    stem.rotation.z = 0.25;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), shared.leafMat);
    leaf.scale.set(1.45, 0.28, 0.72);
    leaf.position.set(fx + 0.14, topY + 0.13, fz - 0.3);
    leaf.rotation.y = 0.35;
    bodyGroup.add(stem, leaf);
    return;
  }

  if (theme === 'jelly') {
    const bGeo = new THREE.SphereGeometry(0.075, 10, 8);
    cells.forEach((c, idx) => {
      const cx = (c.x - (boundsW - 1) / 2) * cellSize;
      const cz = (c.y - (boundsH - 1) / 2) * cellSize;
      for (let k = 0; k < 3; k++) {
        const b = new THREE.Mesh(bGeo, shared.bubbleMat);
        b.position.set(
          cx + Math.sin(seed + idx * 1.9 + k * 2.4) * 0.29,
          topY * (0.45 + k * 0.2),
          cz + Math.cos(seed + idx * 2.6 + k * 1.7) * 0.27
        );
        b.scale.setScalar(0.5 + k * 0.28);
        bodyGroup.add(b);
      }
    });
  }
}
