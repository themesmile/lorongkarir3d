import * as THREE from 'three';
import type { CareerId } from '../shared/catalog';
import { getFloorHeightAt } from './navigation';
import type { HallTexturePack } from './textures';

export interface ArticulatedCharacter {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  headGroup: THREE.Group;
  overheadAnchor: THREE.Object3D;
  vipCrown?: THREE.Mesh;
}

export interface CareerHallSceneRefs {
  hallGroup: THREE.Group;
  corridorLights: Record<CareerId, THREE.PointLight>;
  corridorArches: Record<CareerId, THREE.Group>;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
  };
}

function trackGeo<T extends THREE.BufferGeometry>(
  geo: T,
  store: { geometries: THREE.BufferGeometry[] },
): T {
  store.geometries.push(geo);
  return geo;
}

function trackMat<T extends THREE.Material>(
  mat: T,
  store: { materials: THREE.Material[] },
): T {
  store.materials.push(mat);
  return mat;
}

function makeContactShadow(
  radius: number,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): THREE.Mesh {
  const geo = trackGeo(new THREE.CircleGeometry(radius, 20), disposables);
  geo.rotateX(-Math.PI / 2);
  const mat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x050810,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    disposables,
  );
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  return mesh;
}

function buildFaceFeatures(
  headGroup: THREE.Group,
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
  headHeight: number,
  headWidth: number,
  headDepth: number,
): void {
  const eyeWhiteGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.068, 0.022), disposables);
  const eyePupilGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.048, 0.026), disposables);
  const browGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.02, 0.022), disposables);
  const earGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.09, 0.07), disposables);
  const noseGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.045, 0.04), disposables);
  const mouthGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.022, 0.02), disposables);

  const eyeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }),
    disposables,
  );
  const eyePupilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15 }),
    disposables,
  );
  const mouthMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 }),
    disposables,
  );
  const cheekMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.7 }),
    disposables,
  );
  const cheekGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.028, 0.015), disposables);

  const faceZ = headDepth / 2;
  const eyeY = headHeight * 0.54;
  const eyeX = headWidth * 0.23;

  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
    ew.position.set(side * eyeX, eyeY, faceZ + 0.005);

    const ep = new THREE.Mesh(eyePupilGeo, eyePupilMat);
    ep.position.set(side * (eyeX - 0.004 * side), eyeY - 0.004, faceZ + 0.01);

    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(side * eyeX, eyeY + 0.062, faceZ + 0.008);

    const cheek = new THREE.Mesh(cheekGeo, cheekMat);
    cheek.position.set(side * (eyeX + 0.03), eyeY - 0.052, faceZ + 0.004);

    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * (headWidth / 2 + 0.018), eyeY - 0.01, -0.01);

    headGroup.add(ew, ep, brow, cheek, ear);
  }

  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, eyeY - 0.045, faceZ + 0.018);

  const mouth = new THREE.Mesh(mouthGeo, mouthMat);
  mouth.position.set(0, eyeY - 0.1, faceZ + 0.008);

  headGroup.add(nose, mouth);
}

const OUTFIT_COLORS = [
  0x38bdf8,
  0xf97316,
  0x10b981,
  0xf43f5e,
  0xeab308,
  0xa855f7,
  0x06b6d4,
  0xfb7185,
];

const HAIR_COLORS = [0x1e1b18, 0x3b2f2f, 0x5c4033, 0x0f172a, 0x78350f];
const HIJAB_COLORS = [0xf43f5e, 0x38bdf8, 0x10b981, 0xa855f7, 0xf59e0b];

export function createVisitorMesh(
  seed: number,
  isVip: boolean,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): ArticulatedCharacter {
  const root = new THREE.Group();
  const contactShadow = makeContactShadow(0.42, disposables);
  root.add(contactShadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const absSeed = Math.abs(seed);
  const outfitColor = isVip ? 0xfacc15 : OUTFIT_COLORS[absSeed % OUTFIT_COLORS.length];
  const accentColor = isVip ? 0x7c3aed : OUTFIT_COLORS[(absSeed + 3) % OUTFIT_COLORS.length];
  const hairColor = HAIR_COLORS[(absSeed * 7) % HAIR_COLORS.length];

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: absSeed % 2 === 0 ? 0xf1c27d : 0xd9a066,
      roughness: 0.62,
    }),
    disposables,
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: outfitColor,
      roughness: isVip ? 0.28 : 0.48,
      metalness: isVip ? 0.35 : 0.08,
    }),
    disposables,
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45 }),
    disposables,
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: absSeed % 3 === 0 ? 0x475569 : absSeed % 3 === 1 ? 0x334155 : 0x1e3a5f,
      roughness: 0.72,
    }),
    disposables,
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.84 }),
    disposables,
  );
  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
    disposables,
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isVip ? 0xfacc15 : absSeed % 2 === 0 ? 0xf8fafc : 0xe11d48,
      roughness: 0.42,
    }),
    disposables,
  );

  // Legs + Sneakers
  const legGeo = trackGeo(new THREE.BoxGeometry(0.155, 0.34, 0.165), disposables);
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.162, 0.08, 0.22), disposables);
  const soleGeo = trackGeo(new THREE.BoxGeometry(0.17, 0.03, 0.23), disposables);

  const makeLeg = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.43, 0);
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.y = -0.17;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.37, 0.025);
    shoe.castShadow = true;
    const sole = new THREE.Mesh(soleGeo, soleMat);
    sole.position.set(0, -0.415, 0.025);
    pivot.add(leg, shoe, sole);
    return pivot;
  };

  const leftLegPivot = makeLeg(-0.11);
  const rightLegPivot = makeLeg(0.11);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // Torso
  const torso = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.44, 0.52, 0.28), disposables),
    shirtMat,
  );
  torso.position.y = 0.7;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const styleVariant = absSeed % 4;
  if (styleVariant === 0 || isVip) {
    const pocket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.14, 0.03), disposables),
      accentMat,
    );
    pocket.position.set(0, 0.56, 0.145);
    const hoodRim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.36, 0.11, 0.24), disposables),
      accentMat,
    );
    hoodRim.position.set(0, 0.94, -0.08);
    bodyGroup.add(pocket, hoodRim);
  } else if (styleVariant === 1) {
    const tee = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.48, 0.295), disposables),
      soleMat,
    );
    tee.position.y = 0.7;
    bodyGroup.add(tee);
  } else if (styleVariant === 2) {
    const stripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.45, 0.09, 0.29), disposables),
      accentMat,
    );
    stripe.position.y = 0.76;
    bodyGroup.add(stripe);
  } else {
    const strap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.07, 0.56, 0.3), disposables),
      soleMat,
    );
    strap.position.set(0, 0.7, 0);
    strap.rotation.z = 0.65;
    bodyGroup.add(strap);
  }

  // Neck + Head + Face + Hair/Hijab
  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.085, 0.08, 10), disposables),
    skinMat,
  );
  neck.position.set(0, 0.98, 0);
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.02, 0);

  const head = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.34, 0.32, 0.32), disposables),
    skinMat,
  );
  head.position.y = 0.16;
  head.castShadow = true;
  headGroup.add(head);

  buildFaceFeatures(headGroup, skinMat, hairMat, disposables, 0.32, 0.34, 0.32);

  const hairVariant = absSeed % 5;
  if (hairVariant === 4 && !isVip) {
    const hijabMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: HIJAB_COLORS[absSeed % HIJAB_COLORS.length],
        roughness: 0.62,
      }),
      disposables,
    );
    const wrapTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.37, 0.15, 0.35), disposables),
      hijabMat,
    );
    wrapTop.position.set(0, 0.29, -0.01);
    const wrapBack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.37, 0.32, 0.14), disposables),
      hijabMat,
    );
    wrapBack.position.set(0, 0.15, -0.12);
    const wrapSides = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.38, 0.24, 0.18), disposables),
      hijabMat,
    );
    wrapSides.position.set(0, 0.16, -0.04);
    const drape = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.34, 0.12, 0.22), disposables),
      hijabMat,
    );
    drape.position.set(0, -0.01, 0.04);
    headGroup.add(wrapTop, wrapBack, wrapSides, drape);
  } else {
    const hairTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.365, 0.13, 0.35), disposables),
      hairMat,
    );
    hairTop.position.set(0, 0.33, -0.01);
    const hairBack = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.36, 0.22, 0.11), disposables),
      hairMat,
    );
    hairBack.position.set(0, 0.19, -0.13);
    headGroup.add(hairTop, hairBack);

    if (hairVariant === 0) {
      const bangs = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.24, 0.06, 0.08), disposables),
        hairMat,
      );
      bangs.position.set(-0.04, 0.28, 0.14);
      headGroup.add(bangs);
    } else if (hairVariant === 1) {
      const pony = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.13, 0.22, 0.12), disposables),
        hairMat,
      );
      pony.position.set(0, 0.14, -0.22);
      pony.rotation.x = 0.25;
      headGroup.add(pony);
    } else if (hairVariant === 2) {
      const puff = new THREE.Mesh(
        trackGeo(new THREE.DodecahedronGeometry(0.13, 0), disposables),
        hairMat,
      );
      puff.position.set(0, 0.38, 0.04);
      headGroup.add(puff);
    } else {
      const beanie = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.375, 0.11, 0.36), disposables),
        accentMat,
      );
      beanie.position.set(0, 0.35, -0.01);
      headGroup.add(beanie);
    }
  }

  let vipCrown: THREE.Mesh | undefined;
  if (isVip) {
    vipCrown = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.13, 0.18, 6), disposables),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          metalness: 0.88,
          roughness: 0.16,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.35,
        }),
        disposables,
      ),
    );
    vipCrown.position.set(0, 0.5, 0);
    headGroup.add(vipCrown);
  }

  bodyGroup.add(headGroup);

  // Arms
  const sleeveGeo = trackGeo(new THREE.BoxGeometry(0.135, 0.18, 0.135), disposables);
  const forearmGeo = trackGeo(new THREE.BoxGeometry(0.105, 0.17, 0.105), disposables);
  const handGeo = trackGeo(new THREE.BoxGeometry(0.105, 0.08, 0.105), disposables);

  const makeArm = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.9, 0);
    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.y = -0.08;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.y = -0.24;
    forearm.castShadow = true;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.35;
    pivot.add(sleeve, forearm, hand);
    return pivot;
  };

  const leftArmPivot = makeArm(-0.29);
  const rightArmPivot = makeArm(0.29);
  bodyGroup.add(leftArmPivot, rightArmPivot);

  const overheadAnchor = new THREE.Object3D();
  overheadAnchor.position.set(0, isVip ? 1.92 : 1.74, 0);
  root.add(overheadAnchor);

  return {
    root,
    bodyGroup,
    contactShadow,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    headGroup,
    overheadAnchor,
    vipCrown,
  };
}

export function createSurpriseBalloonGroup(
  colorHex: number,
  isGold: boolean,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] },
): THREE.Group {
  const group = new THREE.Group();

  const balloonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: isGold ? 0.15 : 0.22,
      metalness: isGold ? 0.88 : 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      emissive: colorHex,
      emissiveIntensity: 0.22,
    }),
    disposables,
  );

  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.24, 14, 12), disposables);
  bulbGeo.scale(0.92, 1.18, 0.92);
  const bulb = new THREE.Mesh(bulbGeo, balloonMat);
  bulb.position.y = 0.42;

  const knotGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.08, 8), disposables);
  const knot = new THREE.Mesh(knotGeo, balloonMat);
  knot.position.y = 0.14;

  const stringGeo = trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.45, 6), disposables);
  const stringMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf8fafc }), disposables);
  const stringMesh = new THREE.Mesh(stringGeo, stringMat);
  stringMesh.position.y = -0.1;

  const starGeo = trackGeo(new THREE.OctahedronGeometry(0.06, 0), disposables);
  const starMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.85,
      roughness: 0.18,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
    }),
    disposables,
  );
  const charm = new THREE.Mesh(starGeo, starMat);
  charm.position.y = -0.32;

  group.add(bulb, knot, stringMesh, charm);
  return group;
}

export function buildCareerHallScene(
  textures: HallTexturePack,
  isSoftwareGl: boolean,
): CareerHallSceneRefs {
  const hallGroup = new THREE.Group();
  const disposables = {
    geometries: [] as THREE.BufferGeometry[],
    materials: [] as THREE.Material[],
  };

  const terraceY = getFloorHeightAt(-2.2); // 1.05 elevated upper terrace

  // LUXURY DARK OBSIDIAN, CHARCOAL-SLATE & 24K CHAMPAGNE GOLD MATERIALS (NOT WHITE)
  const obsidianWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161c2a, roughness: 0.38, metalness: 0.25 }),
    disposables,
  );
  const bronzeSlateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x222a3d, roughness: 0.32, metalness: 0.42 }),
    disposables,
  );
  const darkMarbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.luxuryMarbleFloor,
      roughness: 0.22,
      metalness: 0.18,
    }),
    disposables,
  );
  const champagneGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xeab308,
      metalness: 0.9,
      roughness: 0.18,
      anisotropy: isSoftwareGl ? 0 : 0.75,
      clearcoat: 0.7,
      clearcoatRoughness: 0.14,
    }),
    disposables,
  );
  const platinumMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.82 }),
    disposables,
  );

  // Career Accent Materials
  const pengusahaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3856b6,
      roughness: 0.26,
      metalness: 0.45,
      emissive: 0x223880,
      emissiveIntensity: 0.22,
    }),
    disposables,
  );
  const pengusahaGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c7cfa,
      emissive: 0x3856b6,
      emissiveIntensity: 1.05,
      roughness: 0.18,
    }),
    disposables,
  );
  const karyawanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x380071,
      roughness: 0.26,
      metalness: 0.45,
      emissive: 0x26004f,
      emissiveIntensity: 0.25,
    }),
    disposables,
  );
  const karyawanGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x7e22ce,
      emissiveIntensity: 1.05,
      roughness: 0.18,
    }),
    disposables,
  );

  // PNS GOLD METALLIC PBR MATERIALS (24K Brushed Gold)
  const pnsGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      metalness: 0.94,
      roughness: 0.14,
      anisotropy: isSoftwareGl ? 0 : 0.85,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      emissive: 0xb45309,
      emissiveIntensity: 0.2,
    }),
    disposables,
  );
  const pnsDeepGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd97706,
      metalness: 0.9,
      roughness: 0.2,
      clearcoat: 0.55,
      emissive: 0x92400e,
      emissiveIntensity: 0.16,
    }),
    disposables,
  );
  const pnsGoldGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.15,
      roughness: 0.15,
    }),
    disposables,
  );

  // 1. Extended Luxury Dark Plaza & Lower Hall Marble Floor (y = 0)
  const outerPlaza = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(46, 0.2, 46), disposables),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0b101d, roughness: 0.85 }), disposables),
  );
  outerPlaza.position.set(0, -0.14, 1);
  outerPlaza.receiveShadow = true;
  hallGroup.add(outerPlaza);

  const lowerFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.6, 0.08, 10.6), disposables),
    darkMarbleMat,
  );
  lowerFloor.position.set(0, -0.04, 6.7);
  lowerFloor.receiveShadow = true;
  hallGroup.add(lowerFloor);

  // 2. Elevated Upper Terrace Platform (y = 1.05, z from -2.2 to -9.0) + Sloped Grand Ramp (z = 1.6 to -2.2)
  const upperTerrace = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.6, terraceY + 0.08, 7.2), disposables),
    darkMarbleMat,
  );
  upperTerrace.position.set(0, (terraceY - 0.08) / 2, -5.8);
  upperTerrace.receiveShadow = true;
  hallGroup.add(upperTerrace);

  // Gold edge molding along front lip of the elevated terrace
  const terraceGoldLip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(10.2, 0.1, 0.14), disposables),
    champagneGoldMat,
  );
  terraceGoldLip.position.set(0, terraceY - 0.03, -2.18);
  hallGroup.add(terraceGoldLip);

  // Smooth Sloped Ceremonial Ramp (from z = 1.6, y = 0 up to z = -2.2, y = 1.05)
  const rampRun = 1.6 - -2.2; // 3.8
  const rampLen = Math.hypot(rampRun, terraceY);
  const rampAngle = Math.atan2(terraceY, rampRun);
  const rampSlope = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.6, 0.16, rampLen + 0.08), disposables),
    darkMarbleMat,
  );
  rampSlope.position.set(0, terraceY / 2 - 0.06, -0.3);
  rampSlope.rotation.x = rampAngle;
  rampSlope.receiveShadow = true;
  hallGroup.add(rampSlope);

  // Solid base wedge/steps under ramp edges for architectural solidity
  const rampSupport = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.6, terraceY * 0.5, 2.2), disposables),
    bronzeSlateMat,
  );
  rampSupport.position.set(0, terraceY * 0.25 - 0.02, -1.2);
  hallGroup.add(rampSupport);

  // Side decorative gold-nosed steps flanking the outer edges & between corridors on the slope
  for (const stepIdx of [0, 1, 2, 3, 4]) {
    const frac = (stepIdx + 0.5) / 5;
    const sz = 1.6 - frac * rampRun;
    const sy = frac * terraceY;
    for (const sx of [-4.25, -1.425, 1.425, 4.25]) {
      const stepW = Math.abs(sx) > 3 ? 0.9 : 0.65;
      const stair = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(stepW, 0.12, rampRun / 5 + 0.06), disposables),
        bronzeSlateMat,
      );
      stair.position.set(sx, sy - 0.02, sz);
      const trim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(stepW + 0.02, 0.03, 0.06), disposables),
        champagneGoldMat,
      );
      trim.position.set(sx, sy + 0.045, sz + (rampRun / 10));
      hallGroup.add(stair, trim);
    }
  }

  // 3. Luxury Side Colonnades & Coffered Ceiling (Dark Obsidian & Gold, no hanging obstructions)
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.4, 7.8, 18.8), disposables),
      obsidianWallMat,
    );
    sideWall.position.set(side * 4.85, 3.85, 0.6);
    sideWall.receiveShadow = true;
    hallGroup.add(sideWall);

    // Dual horizontal brass-gold architectural moldings
    for (const my of [1.4, 4.8]) {
      const sideGoldTrim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.1, 0.14, 18.4), disposables),
        champagneGoldMat,
      );
      sideGoldTrim.position.set(side * 4.62, my, 0.6);
      hallGroup.add(sideGoldTrim);
    }

    // Fluted luxury columns with gold bases, gold capitals & warm amber light strips
    for (const pz of [-1.2, 2.2, 5.6, 8.8]) {
      const plinth = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.62, 0.45, 0.62), disposables),
        champagneGoldMat,
      );
      plinth.position.set(side * 4.5, 0.225, pz);

      const col = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.48, 7.0, 0.48), disposables),
        bronzeSlateMat,
      );
      col.position.set(side * 4.5, 3.9, pz);
      col.castShadow = true;

      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.64, 0.3, 0.64), disposables),
        champagneGoldMat,
      );
      cap.position.set(side * 4.5, 7.45, pz);

      const lightStrip = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.08, 6.0, 0.1), disposables),
        pnsGoldGlowMat,
      );
      lightStrip.position.set(side * 4.24, 3.8, pz);
      hallGroup.add(plinth, col, cap, lightStrip);
    }
  }

  // High Coffered Luxury Ceiling Beams (raised well above overhead sign so nothing blocks text)
  for (const az of [-3.2, 2.5, 6.8]) {
    const beam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(9.6, 0.42, 0.48), disposables),
      bronzeSlateMat,
    );
    beam.position.set(0, 7.68, az);
    const beamGold = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(8.8, 0.09, 0.2), disposables),
      champagneGoldMat,
    );
    beamGold.position.set(0, 7.44, az);
    hallGroup.add(beam, beamGold);
  }

  // Grand Overhead Hall Signboard spanning above the elevated 3 corridors (100% unobstructed)
  const grandHeaderBacking = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.2, 1.32, 0.36), disposables),
    bronzeSlateMat,
  );
  grandHeaderBacking.position.set(0, terraceY + 5.2, -2.05);
  grandHeaderBacking.castShadow = true;

  const grandHeaderTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.35, 0.14, 0.42), disposables),
    pnsGoldMat,
  );
  grandHeaderTrim.position.set(0, terraceY + 4.5, -2.05);

  const grandHeaderFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(8.9, 1.15), disposables),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.hallBanner,
        roughness: 0.25,
        emissive: 0xffffff,
        emissiveMap: textures.hallBanner,
        emissiveIntensity: 0.32,
      }),
      disposables,
    ),
  );
  grandHeaderFace.position.set(0, terraceY + 5.2, -1.84);
  hallGroup.add(grandHeaderBacking, grandHeaderTrim, grandHeaderFace);

  // Luxury Obsidian & Gold Planters at Front Side Corners
  const leafMat1 = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.55 }),
    disposables,
  );
  const leafMat2 = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.5 }),
    disposables,
  );
  for (const px of [-3.95, 3.95]) {
    for (const pz of [3.2, 7.2]) {
      const potGroup = new THREE.Group();
      potGroup.position.set(px, 0, pz);
      const pot = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.32, 0.22, 0.55, 14), disposables),
        bronzeSlateMat,
      );
      pot.position.y = 0.275;
      pot.castShadow = true;
      const rim = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.35, 0.34, 0.08, 14), disposables),
        champagneGoldMat,
      );
      rim.position.y = 0.55;
      const f1 = new THREE.Mesh(
        trackGeo(new THREE.DodecahedronGeometry(0.32, 1), disposables),
        leafMat1,
      );
      f1.position.set(0, 0.85, 0);
      f1.castShadow = true;
      const f2 = new THREE.Mesh(
        trackGeo(new THREE.DodecahedronGeometry(0.22, 1), disposables),
        leafMat2,
      );
      f2.position.set(0.14, 1.05, 0.06);
      potGroup.add(pot, rim, f1, f2);
      hallGroup.add(potGroup);
    }
  }

  // 4. THREE ELEVATED LUXURY CAREER CORRIDORS + EXTRA-LONG CARPETS (15m+)
  const corridorLights = {} as Record<CareerId, THREE.PointLight>;
  const corridorArches = {} as Record<CareerId, THREE.Group>;

  const corridorSpecs: Array<{
    id: CareerId;
    centerX: number;
    pillarMat: THREE.Material;
    accentMat: THREE.Material;
    glowMat: THREE.Material;
    carpetColor: number;
    carpetTrimMat: THREE.Material;
    wallColor: number;
    signTex: THREE.CanvasTexture;
    lightColor: number;
    isGold: boolean;
  }> = [
    {
      id: 'pengusaha',
      centerX: -2.85,
      pillarMat: pengusahaMat,
      accentMat: pengusahaMat,
      glowMat: pengusahaGlowMat,
      carpetColor: 0x3856b6,
      carpetTrimMat: champagneGoldMat,
      wallColor: 0x0c2d48,
      signTex: textures.signPengusaha,
      lightColor: 0x5c7cfa,
      isGold: false,
    },
    {
      id: 'karyawan',
      centerX: 0.0,
      pillarMat: karyawanMat,
      accentMat: karyawanMat,
      glowMat: karyawanGlowMat,
      carpetColor: 0x380071,
      carpetTrimMat: platinumMat,
      wallColor: 0x1e1b4b,
      signTex: textures.signKaryawan,
      lightColor: 0xa855f7,
      isGold: false,
    },
    {
      id: 'pns',
      centerX: 2.85,
      pillarMat: pnsGoldMat,
      accentMat: pnsDeepGoldMat,
      glowMat: pnsGoldGlowMat,
      carpetColor: 0x991b1b,
      carpetTrimMat: pnsGoldMat,
      wallColor: 0xb45309,
      signTex: textures.signPnsGold,
      lightColor: 0xfde047,
      isGold: true,
    },
  ];

  for (const spec of corridorSpecs) {
    const archGroup = new THREE.Group();
    archGroup.position.set(spec.centerX, 0, 0);

    const carpetMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: spec.carpetColor,
        roughness: 0.58,
        metalness: 0.12,
        emissive: spec.carpetColor,
        emissiveIntensity: spec.isGold ? 0.1 : 0.2,
      }),
      disposables,
    );

    // --- EXTRA-LONG 3-SEGMENT CARPET (Total 15.2 units from z = +6.4 all the way to z = -8.8) ---
    // Segment A: Lower Hall Carpet (z = 1.6 to 6.4 -> length 4.8, center z = 4.0)
    const carpetLow = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.52, 0.025, 4.8), disposables),
      carpetMat,
    );
    carpetLow.position.set(0, 0.018, 4.0);
    carpetLow.receiveShadow = true;
    archGroup.add(carpetLow);

    for (const ex of [-0.79, 0.79]) {
      const edgeLow = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.09, 0.028, 4.8), disposables),
        spec.carpetTrimMat,
      );
      edgeLow.position.set(ex, 0.02, 4.0);
      archGroup.add(edgeLow);
    }

    // Segment B: Sloped Ramp Carpet (z = -2.2 to 1.6)
    const carpetSlope = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.52, 0.028, rampLen + 0.08), disposables),
      carpetMat,
    );
    carpetSlope.position.set(0, terraceY / 2 + 0.032, -0.3);
    carpetSlope.rotation.x = rampAngle;
    carpetSlope.receiveShadow = true;
    archGroup.add(carpetSlope);

    for (const ex of [-0.79, 0.79]) {
      const edgeSlope = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.09, 0.032, rampLen + 0.08), disposables),
        spec.carpetTrimMat,
      );
      edgeSlope.position.set(ex, terraceY / 2 + 0.035, -0.3);
      edgeSlope.rotation.x = rampAngle;
      archGroup.add(edgeSlope);
    }

    // Segment C: Threshold Carpet into Dark Corridor (z = -2.2 to -3.6), followed by deep dark interior floor
    const carpetTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.52, 0.028, 1.45), disposables),
      carpetMat,
    );
    carpetTop.position.set(0, terraceY + 0.018, -2.92);
    carpetTop.receiveShadow = true;
    archGroup.add(carpetTop);

    for (const ex of [-0.79, 0.79]) {
      const edgeTop = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.09, 0.032, 1.45), disposables),
        spec.carpetTrimMat,
      );
      edgeTop.position.set(ex, terraceY + 0.02, -2.92);
      archGroup.add(edgeTop);
    }

    // --- DARK CORRIDOR INTERIOR (Lorong Berwarna Gelap di balik gerbang) ---
    const darkInteriorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x03050b,
        roughness: 0.94,
        metalness: 0.05,
      }),
      disposables,
    );

    const darkFloor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.38, 0.03, 5.3), disposables),
      darkInteriorMat,
    );
    darkFloor.position.set(0, terraceY + 0.019, -6.2);
    archGroup.add(darkFloor);

    for (const wx of [-1.26, 1.26]) {
      const cWall = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.22, 3.6, 6.6), disposables),
        darkInteriorMat,
      );
      cWall.position.set(wx, terraceY + 1.8, -5.5);
      archGroup.add(cWall);
    }

    const corrRoof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.78, 0.28, 6.6), disposables),
      darkInteriorMat,
    );
    corrRoof.position.set(0, terraceY + 3.74, -5.5);
    archGroup.add(corrRoof);

    // Deep pitch-dark back wall so characters walk into shadow and disappear cleanly
    const darkBackVoid = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.4, 3.55), disposables),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x020307,
        }),
        disposables,
      ),
    );
    darkBackVoid.position.set(0, terraceY + 1.78, -8.7);
    archGroup.add(darkBackVoid);

    // Front Gate Pillars (sitting on terraceY at z = -2.2)
    for (const px of [-1.18, 1.18]) {
      const plinth = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.48, 0.32, 0.56), disposables),
        champagneGoldMat,
      );
      plinth.position.set(px, terraceY + 0.16, -2.2);
      plinth.castShadow = true;

      const column = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.34, 3.15, 0.42), disposables),
        spec.pillarMat,
      );
      column.position.set(px, terraceY + 1.88, -2.2);
      column.castShadow = true;

      const cap = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.46, 0.22, 0.52), disposables),
        champagneGoldMat,
      );
      cap.position.set(px, terraceY + 3.52, -2.2);

      const frontLight = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.08, 2.85, 0.06), disposables),
        spec.glowMat,
      );
      frontLight.position.set(px, terraceY + 1.88, -1.97);

      archGroup.add(plinth, column, cap, frontLight);
    }

    // LARGE CORRIDOR HEADER & SIGNBOARD (2.68 x 1.08 for bold, unmistakable mobile legibility)
    const headerBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.74, 1.12, 0.48), disposables),
      spec.isGold ? pnsGoldMat : champagneGoldMat,
    );
    headerBox.position.set(0, terraceY + 3.65, -2.2);
    headerBox.castShadow = true;

    const signPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.58, 1.0), disposables),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: spec.signTex,
          roughness: spec.isGold ? 0.2 : 0.28,
          metalness: spec.isGold ? 0.35 : 0.08,
          emissive: 0xffffff,
          emissiveMap: spec.signTex,
          emissiveIntensity: 0.26,
        }),
        disposables,
      ),
    );
    signPlane.position.set(0, terraceY + 3.65, -1.94);
    archGroup.add(headerBox, signPlane);

    // Career Emblem Sculpture on Top of Gate Header
    const emblemGroup = new THREE.Group();
    emblemGroup.position.set(0, terraceY + 4.3, -2.15);
    if (spec.id === 'pengusaha') {
      for (let b = 0; b < 3; b++) {
        const h = 0.16 + b * 0.11;
        const bar = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.12, h, 0.12), disposables),
          pengusahaGlowMat,
        );
        bar.position.set((b - 1) * 0.17, h / 2, 0);
        emblemGroup.add(bar);
      }
    } else if (spec.id === 'karyawan') {
      const t1 = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.42, 0.16), disposables),
        platinumMat,
      );
      t1.position.set(-0.11, 0.21, 0);
      const t2 = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.18, 0.3, 0.16), disposables),
        karyawanGlowMat,
      );
      t2.position.set(0.11, 0.15, 0);
      emblemGroup.add(t1, t2);
    } else {
      const starCore = new THREE.Mesh(
        trackGeo(new THREE.OctahedronGeometry(0.22, 0), disposables),
        pnsGoldMat,
      );
      starCore.position.set(0, 0.24, 0);
      const ring = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.28, 0.045, 8, 24), disposables),
        pnsGoldGlowMat,
      );
      ring.position.set(0, 0.24, 0);
      emblemGroup.add(starCore, ring);
    }
    archGroup.add(emblemGroup);

    // Front Gate Accent PointLight (lights only the gate/arch, keeping corridor interior dark)
    const cLight = new THREE.PointLight(spec.lightColor, spec.isGold ? 1.35 : 0.95, 5.5, 1.6);
    cLight.position.set(0, terraceY + 2.8, -1.25);
    archGroup.add(cLight);

    corridorLights[spec.id] = cLight;
    corridorArches[spec.id] = archGroup;
    hallGroup.add(archGroup);
  }

  return {
    hallGroup,
    corridorLights,
    corridorArches,
    disposables,
  };
}
