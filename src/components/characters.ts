import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ProviderId } from '../../shared/types.ts';
import { PROVIDERS } from '../../shared/providers.ts';
import { createClawd, type ClawdRig, type ClawdUpdate } from './Clawd.ts';

export type ProviderCharacterRig = ClawdRig;

const INK = 0x1a1b26;
const CROWN = 0xe8b84a;
/** Orbit's ring lies close to flat, so it never crosses the face. */
const HALO_TILT = 1.45;

function roundedBox(w: number, h: number, d: number, r: number): RoundedBoxGeometry {
  return new RoundedBoxGeometry(w, h, d, 4, Math.min(r, Math.min(w, h, d) * 0.48));
}

function mixColor(a: THREE.Color, b: THREE.Color, k: number): THREE.Color {
  return a.clone().lerp(b, k);
}

function createCrownGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.24, 0);
  shape.lineTo(-0.24, 0.15);
  shape.lineTo(-0.12, 0.06);
  shape.lineTo(0, 0.21);
  shape.lineTo(0.12, 0.06);
  shape.lineTo(0.24, 0.15);
  shape.lineTo(0.24, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/** Classic mouse-pointer outline, centred, for Pointer's signature cursor. */
function createPointerGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0, -0.42);
  shape.lineTo(0.1, -0.32);
  shape.lineTo(0.17, -0.47);
  shape.lineTo(0.25, -0.43);
  shape.lineTo(0.18, -0.29);
  shape.lineTo(0.31, -0.28);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.016, bevelSegments: 2 });
  geo.center();
  return geo;
}

/** A small curved smile shared by the four bots. */
function createSmile(material: THREE.Material, width: number): THREE.Mesh {
  const smile = new THREE.Mesh(new THREE.TorusGeometry(width, 0.014, 8, 20, Math.PI), material);
  smile.rotation.z = Math.PI;
  return smile;
}

function addEmotes(anim: THREE.Group, topY: number) {
  const dots = new THREE.Group();
  dots.position.set(0, topY, 0.05);
  const dotsMat = new THREE.MeshBasicMaterial({ color: 0x86b0ff });
  const dotGeo = new THREE.SphereGeometry(0.045, 12, 10);
  for (let i = 0; i < 3; i++) {
    const dot = new THREE.Mesh(dotGeo, dotsMat);
    dot.position.set((i - 1) * 0.14, 0, 0);
    dots.add(dot);
  }
  dots.visible = false;
  anim.add(dots);

  const bang = new THREE.Group();
  bang.position.set(0, topY, 0.05);
  const bangMat = new THREE.MeshBasicMaterial({ color: 0xf2b84b });
  const bangBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.13, 4, 10), bangMat);
  bangBar.position.y = 0.07;
  const bangDot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), bangMat);
  bangDot.position.y = -0.11;
  bang.add(bangBar, bangDot);
  bang.visible = false;
  anim.add(bang);
  return { dots, dotsMat, bang, bangMat };
}

interface ArmRig {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
}

/**
 * Builds Forge (Codex), Nomad (OpenCode), Pointer (Cursor) and Orbit (Agy). Every character uses
 * its provider colour, keeps a small pod-colour bias so it still reads in its pod, and shares the
 * ClawdRig update contract so the scene can drive the same status poses.
 */
function createBotCharacter(provider: Exclude<ProviderId, 'claude'>, options: { color: string; lead: boolean }): ProviderCharacterRig {
  const def = PROVIDERS[provider];
  const dept = new THREE.Color(options.color);
  const primary = mixColor(new THREE.Color(def.color), dept, 0.15);
  if (options.lead) primary.offsetHSL(0, 0.02, 0.05);
  const dark = primary.clone().multiplyScalar(0.52);
  const light = primary.clone().lerp(new THREE.Color(0xffffff), 0.18);

  const bodyMat = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.62, metalness: 0.18 });
  const limbMat = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.72, metalness: 0.22 });
  const trimMat = new THREE.MeshStandardMaterial({ color: light, roughness: 0.5, metalness: 0.28 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x10131c, roughness: 0.3, metalness: 0.35 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xbdf1ff, toneMapped: false });
  const crownMat = new THREE.MeshStandardMaterial({
    color: CROWN,
    metalness: 0.6,
    roughness: 0.28,
    emissive: new THREE.Color(0x6b4a08),
    emissiveIntensity: 0.35,
  });

  const group = new THREE.Group();
  group.name = `character-${provider}`;
  const anim = new THREE.Group();
  group.add(anim);
  const chassis = new THREE.Group();
  anim.add(chassis);

  const eyes: THREE.Mesh[] = [];
  const arms: ArmRig[] = [];
  let face: THREE.Group | null = null;
  let faceY = 0;
  let halo: THREE.Mesh | null = null;
  let hoverRing: THREE.Mesh | null = null;
  let floating = false;
  let topY = 1.32;
  let crownY = 0.78;

  const addArm = (side: -1 | 1, x: number, y: number, z: number, mesh: THREE.Object3D, baseZ = side * 0.18): void => {
    const arm = new THREE.Group();
    arm.position.set(x, y, z);
    mesh.position.set(side * 0.08, 0, 0);
    arm.add(mesh);
    chassis.add(arm);
    arms.push({ group: arm, baseX: 0, baseZ });
  };

  if (provider === 'codex') {
    chassis.position.set(0, 0.24, 0);
    const footGeo = roundedBox(0.24, 0.18, 0.3, 0.05);
    for (const x of [-0.27, 0.27]) {
      for (const z of [-0.16, 0.16]) {
        const foot = new THREE.Mesh(footGeo, limbMat);
        foot.position.set(x, 0.09, z);
        foot.castShadow = true;
        foot.receiveShadow = true;
        chassis.add(foot);
      }
    }
    const torso = new THREE.Mesh(roundedBox(0.78, 0.62, 0.52, 0.12), bodyMat);
    torso.position.set(0, 0.36, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    chassis.add(torso);
    const chest = new THREE.Mesh(roundedBox(0.54, 0.15, 0.04, 0.03), limbMat);
    chest.position.set(0, 0.16, 0.265);
    chassis.add(chest);
    face = new THREE.Group();
    face.position.set(0, 0.46, 0.275);
    const visor = new THREE.Mesh(roundedBox(0.56, 0.15, 0.05, 0.045), eyeMat);
    face.add(visor);
    const visorGlow = new THREE.Mesh(roundedBox(0.4, 0.045, 0.02, 0.02), glowMat);
    visorGlow.position.set(0, 0, 0.03);
    face.add(visorGlow);
    eyes.push(visor);
    chassis.add(face);
    const smile = createSmile(glowMat, 0.07);
    smile.position.set(0, 0.29, 0.272);
    chassis.add(smile);
    for (const x of [-0.41, 0.41]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 16), trimMat);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(x, 0.52, 0);
      chassis.add(bolt);
    }
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8), limbMat);
    antenna.position.set(0.26, 0.8, -0.04);
    chassis.add(antenna);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), new THREE.MeshBasicMaterial({ color: 0x9dffcf, toneMapped: false }));
    beacon.position.set(0.26, 0.96, -0.04);
    chassis.add(beacon);
    const clampGeo = roundedBox(0.2, 0.16, 0.28, 0.045);
    addArm(-1, -0.47, 0.38, 0.02, new THREE.Mesh(clampGeo, limbMat), -0.22);
    addArm(1, 0.47, 0.38, 0.02, new THREE.Mesh(clampGeo, limbMat), 0.22);
    crownY = 0.8;
    topY = 1.36;
  } else if (provider === 'opencode') {
    floating = true;
    chassis.position.set(0, 0.42, 0);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.38, 8, 20), bodyMat);
    body.position.set(0, 0.2, 0);
    body.castShadow = true;
    chassis.add(body);
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xd8b57a, roughness: 0.9 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.045, 32), hatMat);
    brim.position.set(0, 0.55, 0);
    brim.castShadow = true;
    chassis.add(brim);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.235, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
    dome.position.set(0, 0.56, 0);
    dome.castShadow = true;
    chassis.add(dome);
    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.028, 8, 32), limbMat);
    hatBand.rotation.x = Math.PI / 2;
    hatBand.position.set(0, 0.59, 0);
    chassis.add(hatBand);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.272, 0.055, 10, 28), new THREE.MeshStandardMaterial({ color: 0xe8936b, roughness: 0.85 }));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, -0.03, 0);
    chassis.add(scarf);
    const pack = new THREE.Mesh(roundedBox(0.34, 0.36, 0.16, 0.07), limbMat);
    pack.position.set(0, 0.2, -0.3);
    pack.castShadow = true;
    chassis.add(pack);
    const smile = createSmile(glowMat, 0.06);
    smile.position.set(0, 0.14, 0.27);
    chassis.add(smile);
    face = new THREE.Group();
    face.position.set(0, 0.28, 0.24);
    const socket = new THREE.Mesh(roundedBox(0.34, 0.2, 0.08, 0.06), eyeMat);
    face.add(socket);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), glowMat);
    lens.position.set(0, 0, 0.055);
    face.add(lens);
    eyes.push(socket);
    chassis.add(face);
    const finGeo = roundedBox(0.14, 0.4, 0.3, 0.055);
    addArm(-1, -0.35, 0.22, 0, new THREE.Mesh(finGeo, trimMat), -0.32);
    addArm(1, 0.35, 0.22, 0, new THREE.Mesh(finGeo, trimMat), 0.32);
    hoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.028, 10, 40),
      new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.8, toneMapped: false }),
    );
    hoverRing.rotation.x = Math.PI / 2;
    hoverRing.position.y = 0.09;
    anim.add(hoverRing);
    crownY = 0.86;
    topY = 1.48;
  } else if (provider === 'cursor') {
    floating = true;
    chassis.position.set(0, 0.4, 0);
    const body = new THREE.Mesh(roundedBox(0.62, 0.66, 0.46, 0.11), bodyMat);
    body.position.set(0, 0.3, 0);
    body.castShadow = true;
    chassis.add(body);
    const pointer = new THREE.Mesh(createPointerGeometry(), new THREE.MeshStandardMaterial({ color: 0xf6f2ff, roughness: 0.4, metalness: 0.1 }));
    pointer.position.set(0.3, 0.92, 0);
    pointer.rotation.z = -0.12;
    pointer.castShadow = true;
    chassis.add(pointer);
    const tail = new THREE.Mesh(roundedBox(0.16, 0.26, 0.14, 0.04), limbMat);
    tail.position.set(0, 0.28, -0.28);
    tail.rotation.x = -0.4;
    chassis.add(tail);
    face = new THREE.Group();
    face.position.set(0, 0.38, 0.245);
    const screen = new THREE.Mesh(roundedBox(0.44, 0.22, 0.05, 0.04), eyeMat);
    face.add(screen);
    const smile = createSmile(glowMat, 0.055);
    smile.position.set(0, 0.17, 0.25);
    chassis.add(smile);
    for (const x of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(roundedBox(0.065, 0.13, 0.025, 0.02), glowMat);
      eye.position.set(x, 0, 0.035);
      face.add(eye);
      eyes.push(eye);
    }
    chassis.add(face);
    const handGeo = roundedBox(0.17, 0.17, 0.17, 0.05);
    addArm(-1, -0.46, 0.28, 0.04, new THREE.Mesh(handGeo, trimMat), -0.3);
    addArm(1, 0.46, 0.28, 0.04, new THREE.Mesh(handGeo, trimMat), 0.3);
    crownY = 0.72;
    topY = 1.54;
  } else {
    floating = true;
    chassis.position.set(0, 0.24, 0);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 28, 20), bodyMat);
    body.position.set(0, 0.48, 0);
    body.castShadow = true;
    chassis.add(body);
    face = new THREE.Group();
    face.position.set(0, 0.54, 0.34);
    const glass = new THREE.Mesh(roundedBox(0.46, 0.27, 0.13, 0.09), eyeMat);
    face.add(glass);
    for (const x of [-0.11, 0.11]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), glowMat);
      eye.position.set(x, 0.01, 0.075);
      face.add(eye);
      eyes.push(eye);
    }
    chassis.add(face);
    const podGeo = new THREE.SphereGeometry(0.14, 16, 12);
    addArm(-1, -0.43, 0.46, 0, new THREE.Mesh(podGeo, trimMat), -0.3);
    addArm(1, 0.43, 0.46, 0, new THREE.Mesh(podGeo, trimMat), 0.3);
    halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.57, 0.026, 10, 48),
      new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85, toneMapped: false }),
    );
    halo.rotation.x = HALO_TILT;
    halo.position.set(0, 0.23, 0);
    chassis.add(halo);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 12), trimMat);
    moon.position.set(0.57, 0, 0);
    halo.add(moon);
    const smile = createSmile(glowMat, 0.06);
    smile.position.set(0, 0.36, 0.375);
    chassis.add(smile);
    crownY = 0.9;
    topY = 1.48;
  }

  if (options.lead) {
    const crown = new THREE.Mesh(createCrownGeometry(), crownMat);
    crown.position.set(0, crownY, 0);
    crown.castShadow = true;
    chassis.add(crown);
  }

  const emotes = addEmotes(anim, topY);
  faceY = face ? face.position.y : 0;

  const update = ({ status, time, phase, reducedMotion, selected, hovered }: ClawdUpdate): void => {
    const amp = reducedMotion ? 0 : 1;
    const t = reducedMotion ? 0 : time;
    const perk = selected || hovered ? 0.06 : 0;

    anim.position.set(0, 0, 0);
    anim.rotation.set(0, 0, 0);
    chassis.position.y = provider === 'codex' ? 0.24 : provider === 'opencode' ? 0.42 : provider === 'cursor' ? 0.4 : 0.24;
    chassis.rotation.set(0, 0, 0);
    chassis.scale.set(1, 1, 1);
    if (face) {
      face.position.x = 0;
      face.position.y = faceY;
      face.rotation.set(0, 0, 0);
    }
    for (const eye of eyes) {
      eye.scale.set(1, 1, 1);
      eye.rotation.set(0, 0, 0);
    }
    for (const arm of arms) {
      arm.group.rotation.set(arm.baseX, 0, arm.baseZ);
    }
    emotes.dots.visible = false;
    emotes.bang.visible = false;
    emotes.dots.position.set(0, topY, 0.05);
    emotes.bang.position.set(0, topY, 0.05);
    if (hoverRing) {
      hoverRing.rotation.z = t * 0.8 + phase;
      hoverRing.scale.setScalar(1);
    }
    if (halo) {
      halo.rotation.z = t * 0.7 + phase;
      halo.rotation.x = HALO_TILT + Math.sin(t * 0.8 + phase) * 0.06 * amp;
    }

    const arm = (i: number): ArmRig | undefined => arms[i];
    const setArmRot = (i: number, x: number, z?: number): void => {
      const a = arm(i);
      if (!a) return;
      a.group.rotation.x = x;
      if (z !== undefined) a.group.rotation.z = z;
    };

    switch (status) {
      case 'thinking': {
        const sway = Math.sin(t * 1.9 + phase);
        anim.position.y = (0.015 + Math.sin(t * 2.3 + phase) * 0.016) * amp;
        chassis.rotation.z = sway * 0.09 * amp;
        chassis.rotation.x = -0.05;
        if (face) {
          face.position.y = faceY + 0.035;
          face.position.x = Math.sin(t * 1.1 + phase) * 0.045 * amp;
        }
        eyes.forEach((e) => e.scale.set(1, 1.08, 1));
        setArmRot(0, -0.15, -0.28);
        setArmRot(1, -0.45, 0.58 + sway * 0.08 + perk);
        emotes.dots.visible = true;
        emotes.dots.position.y = topY + Math.sin(t * 2.4 + phase) * 0.035 * amp;
        emotes.dots.children.forEach((child, i) => {
          const dot = child as THREE.Mesh;
          dot.position.y = Math.sin(t * 4 + phase + i * 0.9) * 0.05 * amp;
          const s = 0.78 + 0.3 * Math.max(0, Math.sin(t * 4 + phase - i * 0.8));
          dot.scale.setScalar(s);
        });
        break;
      }
      case 'working': {
        const tap = Math.sin(t * 11 + phase);
        const bounce = Math.abs(Math.sin(t * 6.5 + phase));
        anim.position.y = (floating ? 0.04 : 0) + bounce * 0.022 * amp;
        chassis.rotation.x = 0.12 + Math.sin(t * 6.5 + phase) * 0.025 * amp;
        chassis.rotation.z = Math.sin(t * 3.25 + phase) * 0.02 * amp;
        chassis.scale.set(1, 1 + bounce * 0.015 * amp, 1);
        eyes.forEach((e) => e.scale.set(1, 0.62, 1));
        setArmRot(0, -0.85 + tap * 0.36, -0.35);
        setArmRot(1, -0.85 - tap * 0.36, 0.35);
        if (face) face.position.y = faceY - 0.005;
        break;
      }
      case 'waiting': {
        const hop = Math.abs(Math.sin(t * 4.4 + phase));
        anim.position.y = (floating ? 0.02 : 0) + hop * 0.13 * amp;
        const land = 1 - hop;
        chassis.scale.set(1 + land * 0.06 * amp, 1 - land * 0.05 * amp, 1 + land * 0.06 * amp);
        chassis.rotation.z = Math.sin(t * 2.2 + phase) * 0.05 * amp;
        eyes.forEach((e) => e.scale.set(1, 1.15, 1));
        setArmRot(0, -0.2, -0.75 - Math.sin(t * 4.4 + phase) * 0.15 * amp);
        setArmRot(1, -0.2, 0.75 + Math.sin(t * 4.4 + phase) * 0.15 * amp);
        emotes.bang.visible = true;
        emotes.bangMat.color.setHex(0xf2b84b);
        emotes.bang.position.y = topY + Math.sin(t * 4.4 + phase) * 0.05 * amp;
        emotes.bang.rotation.z = Math.sin(t * 3 + phase) * 0.12 * amp;
        break;
      }
      case 'error': {
        const shake = Math.sin(t * 24 + phase);
        anim.position.x = shake * 0.035 * amp;
        anim.position.y = (floating ? 0.03 : 0) + Math.abs(Math.sin(t * 8 + phase)) * 0.02 * amp;
        anim.rotation.z = Math.sin(t * 17 + phase) * 0.08 * amp;
        eyes.forEach((e, i) => {
          e.scale.set(1, 0.32, 1);
          e.rotation.z = (i === 0 ? 1 : -1) * 0.35;
        });
        setArmRot(0, 0, -0.9 + shake * 0.15 * amp);
        setArmRot(1, 0, 0.9 + shake * 0.15 * amp);
        emotes.bang.visible = true;
        emotes.bangMat.color.setHex(0xff6b6b);
        emotes.bang.position.y = topY + Math.sin(t * 6 + phase) * 0.03 * amp;
        emotes.bang.rotation.z = 0.2 + shake * 0.16 * amp;
        break;
      }
      case 'idle':
      default: {
        const breath = Math.sin(t * 1.5 + phase);
        anim.position.y = breath * (floating ? 0.035 : 0.012) * amp;
        chassis.scale.set(1 - breath * 0.012 * amp, 1 + breath * 0.02 * amp, 1 - breath * 0.012 * amp);
        if (face) face.position.x = Math.sin(t * 0.4 + phase) * 0.035 * amp;
        setArmRot(0, 0, -0.18 - breath * 0.04 * amp - perk);
        setArmRot(1, 0, 0.18 - breath * 0.04 * amp + perk);
        const blinkCycle = (t + phase * 1.3) % 4.6;
        const blink = reducedMotion ? 0 : blinkCycle < 0.13 ? Math.sin((blinkCycle / 0.13) * Math.PI) : 0;
        const eyeScale = 1 - blink * 0.88;
        eyes.forEach((e) => e.scale.set(1, eyeScale, 1));
        break;
      }
    }
  };

  const dispose = (): void => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    });
  };

  return { group, update, dispose };
}

export function createProviderCharacter(provider: ProviderId | undefined, options: { color: string; lead: boolean }): ProviderCharacterRig {
  const id: ProviderId = provider ?? 'claude';
  if (id === 'claude') return createClawd(options);
  return createBotCharacter(id, options);
}
