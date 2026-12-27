import * as THREE from 'three';
import { MONSTER_PALETTES } from './palette';
import { buildSmoothSlimeGeometry } from './slime3dContour';
import { Cell, MonsterColorId, MonsterThemeId } from './types';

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
}

export function createThemeSharedMaterials(
  grassTex: THREE.CanvasTexture,
  dirtTex: THREE.CanvasTexture
): ThemeSharedMaterials {
  return {
    leafMat: new THREE.MeshStandardMaterial({ color: '#3aa83e', roughness: 0.38, metalness: 0.02 }),
    stemMat: new THREE.MeshStandardMaterial({ color: '#6b4220', roughness: 0.72, metalness: 0.0 }),
    seedMat: new THREE.MeshStandardMaterial({ color: '#ffe87c', roughness: 0.4, metalness: 0.0 }),
    cherryMat: new THREE.MeshPhysicalMaterial({
      color: '#d91f3b',
      roughness: 0.08,
      clearcoat: 1.0,
    }),
    icingMats: [
      new THREE.MeshStandardMaterial({ color: '#fff8ec', roughness: 0.32, metalness: 0.0 }),
      new THREE.MeshStandardMaterial({ color: '#ffd3e1', roughness: 0.3, metalness: 0.0 }),
      new THREE.MeshStandardMaterial({ color: '#5c341d', roughness: 0.35, metalness: 0.0 }),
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
    grassTopMat: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.72, metalness: 0.0 }),
    dirtSideMat: new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.85, metalness: 0.0 }),
  };
}

/**
 * Attach cute 3D theme accessories directly to a slime monster's bodyGroup.
 * Anchored around the monster's face center `(fx, topY, fz)` so ears, leaves, sprinkles,
 * starfish, and icing always look adorable regardless of polyomino shape!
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
  primaryMat: THREE.Material
): void {
  const topY = blockHeight;
  const pal = MONSTER_PALETTES[primaryColor];
  const darkColorMat = new THREE.MeshStandardMaterial({
    color: pal.topDark,
    roughness: 0.35,
  });

  if (theme === 'strawberry') {
    // Green leafy crown on top edge + cute yellow seeds dotted across cells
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
      const offsets: Array<[number, number]> = [
        [-0.28, -0.24],
        [0.29, -0.22],
        [-0.26, 0.26],
        [0.24, 0.28],
      ];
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

  if (theme === 'cat') {
    const earGeo = new THREE.ConeGeometry(0.18, 0.32, 4);
    const innerGeo = new THREE.ConeGeometry(0.1, 0.2, 4);
    for (const side of [-1, 1] as const) {
      const eg = new THREE.Group();
      const outer = new THREE.Mesh(earGeo, primaryMat);
      outer.rotation.y = Math.PI / 4;
      const inner = new THREE.Mesh(innerGeo, shared.innerEarPinkMat);
      inner.rotation.y = Math.PI / 4;
      inner.position.set(0, -0.02, 0.055);
      eg.add(outer, inner);
      eg.position.set(fx + side * (eyeGap + 0.08), topY + 0.08, fz - 0.28);
      eg.rotation.z = side * -0.28;
      eg.rotation.x = -0.25;
      bodyGroup.add(eg);
    }
    // Cute tiny cat nose & whiskers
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

  if (theme === 'dog') {
    // Floppy puppy ears + round black nose + tiny tongue!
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

  if (theme === 'animal') {
    // Bear (variant 0,2) or Bunny (variant 1)!
    if (variant === 1) {
      // Cute Bunny long ears!
      const earGeo = new THREE.CapsuleGeometry(0.095, 0.42, 6, 10);
      const innerGeo = new THREE.CapsuleGeometry(0.05, 0.28, 4, 8);
      for (const side of [-1, 1] as const) {
        const eg = new THREE.Group();
        const outer = new THREE.Mesh(earGeo, primaryMat);
        const inner = new THREE.Mesh(innerGeo, shared.innerEarPinkMat);
        inner.position.set(0, 0, 0.05);
        eg.add(outer, inner);
        eg.position.set(fx + side * (eyeGap * 0.85), topY + 0.18, fz - 0.28);
        eg.rotation.x = -0.58;
        eg.rotation.z = side * -0.18;
        bodyGroup.add(eg);
      }
    } else {
      // Cute Bear round ears + cream snout!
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
    }
    return;
  }

  if (theme === 'dessert') {
    // Sweet Donut / Cake seamless glaze icing + Sprinkles + Cherry on top!
    const icingMat = shared.icingMats[variant % shared.icingMats.length];
    const icingGeo = buildSmoothSlimeGeometry(
      cells,
      boundsW,
      boundsH,
      cellSize,
      0.065,
      {
        cornerRadius: 0.26,
        bevelSize: 0.028,
        bevelThickness: 0.02,
        bevelSegments: 2,
        inset: 0.13,
      }
    );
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
    // Cute glossy cherry on top back edge!
    const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), shared.cherryMat);
    cherry.position.set(fx + 0.22, topY + 0.12, fz - 0.3);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.16, 6), shared.stemMat);
    stem.position.set(fx + 0.26, topY + 0.24, fz - 0.3);
    stem.rotation.z = -0.35;
    bodyGroup.add(cherry, stem);
    return;
  }

  if (theme === 'ocean') {
    // Little ocean fin + orange starfish + sparkling sea bubbles!
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 4), darkColorMat);
    fin.scale.set(0.42, 1, 1.1);
    fin.position.set(fx, topY + 0.11, fz - 0.36);
    fin.rotation.x = -0.45;
    bodyGroup.add(fin);

    // 5-arm mini starfish pinned on the first cell corner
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
    // Cute fruit stem + glossy leaf on top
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
    // Extra sparkling crystal bubbles suspended inside & near top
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
