import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AgentRunStatus } from '../../shared/types.ts';

/**
 * Clawd — the Claude character — built procedurally in Three.js from the design and animation
 * principles in vendor/ClaudeAnimationBase: blocky clay body, four stubby legs, two arm nubs,
 * dark slit eyes and a lead crown. Expressions and motion are per-status poses.
 */
export interface ClawdUpdate {
  status: AgentRunStatus;
  time: number;
  phase: number;
  reducedMotion: boolean;
  selected: boolean;
  hovered: boolean;
}

export interface ClawdRig {
  group: THREE.Group;
  update: (state: ClawdUpdate) => void;
  dispose: () => void;
}

const CLAY = new THREE.Color(0xd97757);
const CLAY_DARK = new THREE.Color(0xa84d33);
const INK = 0x241c2b;
const CROWN = 0xe8b84a;

function mixColor(a: THREE.Color, b: THREE.Color, k: number): THREE.Color {
  return a.clone().lerp(b, k);
}

function roundedBox(w: number, h: number, d: number, radius: number): RoundedBoxGeometry {
  return new RoundedBoxGeometry(w, h, d, 4, radius);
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

export function createClawd(options: { color: string; lead: boolean }): ClawdRig {
  const dept = new THREE.Color(options.color);
  const bodyColor = mixColor(CLAY, dept, 0.1);
  const darkColor = mixColor(CLAY_DARK, dept, 0.12);
  if (options.lead) bodyColor.offsetHSL(0, 0.02, 0.04);

  const group = new THREE.Group();
  group.name = 'clawd';

  const anim = new THREE.Group();
  group.add(anim);

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.82, metalness: 0.02 });
  const limbMat = new THREE.MeshStandardMaterial({ color: darkColor, roughness: 0.86, metalness: 0.02 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.35, metalness: 0.05 });
  const crownMat = new THREE.MeshStandardMaterial({
    color: CROWN,
    metalness: 0.6,
    roughness: 0.28,
    emissive: new THREE.Color(0x6b4a08),
    emissiveIntensity: 0.35,
  });
  const dotsMat = new THREE.MeshBasicMaterial({ color: 0x86b0ff });
  const bangMat = new THREE.MeshBasicMaterial({ color: 0xf2b84b });

  // Four stubby legs reach the floor with a clear gap under the body so the silhouette reads as
  // Clawd (10u body + 2.2u legs in the ClaudeAnimationBase reference sheet).
  const legGeo = roundedBox(0.16, 0.24, 0.16, 0.055);
  const legPositions: [number, number][] = [
    [-0.28, 0.16],
    [0.28, 0.16],
    [-0.28, -0.16],
    [0.28, -0.16],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, limbMat);
    leg.position.set(lx, 0.12, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    anim.add(leg);
  }

  // Body chassis pivots at the hip so status poses can lean and squash.
  const chassis = new THREE.Group();
  chassis.position.set(0, 0.26, 0);
  anim.add(chassis);

  const bodyGeo = roundedBox(0.86, 0.64, 0.56, 0.15);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.set(0, 0.32, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  chassis.add(body);

  // A slightly darker lower band gives the blocky silhouette some weight.
  const bellyGeo = roundedBox(0.7, 0.13, 0.03, 0.03);
  const belly = new THREE.Mesh(bellyGeo, limbMat);
  belly.position.set(0, 0.13, 0.275);
  chassis.add(belly);

  // Face: two dark vertical slit eyes.
  const face = new THREE.Group();
  face.position.set(0, 0.39, 0.292);
  chassis.add(face);
  const eyeGeo = roundedBox(0.062, 0.16, 0.04, 0.02);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.19, 0, 0.006);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.19, 0, 0.006);
  face.add(eyeL, eyeR);
  const mouth = new THREE.Mesh(roundedBox(0.09, 0.028, 0.03, 0.012), eyeMat);
  mouth.position.set(0, -0.125, 0.006);
  face.add(mouth);

  // Little arm nubs pivot at the lower sides of the body.
  const armGeo = roundedBox(0.2, 0.11, 0.2, 0.05);
  const armL = new THREE.Group();
  armL.position.set(-0.43, 0.25, 0.05);
  const armLMesh = new THREE.Mesh(armGeo, bodyMat);
  armLMesh.position.set(-0.09, 0, 0.02);
  armLMesh.castShadow = true;
  armL.add(armLMesh);
  chassis.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.43, 0.25, 0.05);
  const armRMesh = new THREE.Mesh(armGeo, bodyMat);
  armRMesh.position.set(0.09, 0, 0.02);
  armRMesh.castShadow = true;
  armR.add(armRMesh);
  chassis.add(armR);

  // Lead crown.
  if (options.lead) {
    const crownGeo = createCrownGeometry();
    const crown = new THREE.Mesh(crownGeo, crownMat);
    crown.position.set(0, 0.76, 0.02);
    crown.castShadow = true;
    chassis.add(crown);
  }

  // Emotes: thinking dots and a waiting/error exclamation mark.
  const dots = new THREE.Group();
  dots.position.set(0, 1.3, 0.05);
  const dotGeo = new THREE.SphereGeometry(0.045, 12, 10);
  for (let i = 0; i < 3; i++) {
    const dot = new THREE.Mesh(dotGeo, dotsMat);
    dot.position.set((i - 1) * 0.14, 0, 0);
    dots.add(dot);
  }
  dots.visible = false;
  anim.add(dots);

  const bang = new THREE.Group();
  bang.position.set(0, 1.31, 0.05);
  const bangBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.13, 4, 10), bangMat);
  bangBar.position.y = 0.07;
  const bangDot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), bangMat);
  bangDot.position.y = -0.11;
  bang.add(bangBar, bangDot);
  bang.visible = false;
  anim.add(bang);

  const update = ({ status, time, phase, reducedMotion, selected, hovered }: ClawdUpdate): void => {
    const amp = reducedMotion ? 0 : 1;
    const t = reducedMotion ? 0 : time;

    anim.position.set(0, 0, 0);
    anim.rotation.set(0, 0, 0);
    chassis.position.set(0, 0.26, 0);
    chassis.rotation.set(0, 0, 0);
    chassis.scale.set(1, 1, 1);
    face.position.set(0, 0.39, 0.292);
    eyeL.scale.set(1, 1, 1);
    eyeR.scale.set(1, 1, 1);
    eyeL.rotation.set(0, 0, 0);
    eyeR.rotation.set(0, 0, 0);
    armL.rotation.set(0, 0, -0.18);
    armR.rotation.set(0, 0, 0.18);
    dots.visible = false;
    bang.visible = false;
    const perk = selected || hovered ? 0.06 : 0;

    switch (status) {
      case 'thinking': {
        const sway = Math.sin(t * 1.9 + phase);
        anim.position.y = (0.015 + Math.sin(t * 2.3 + phase) * 0.012) * amp;
        chassis.rotation.z = sway * 0.09 * amp;
        chassis.rotation.x = -0.05;
        face.position.y = 0.39 + 0.035;
        face.position.x = Math.sin(t * 1.1 + phase) * 0.045 * amp;
        eyeL.scale.y = 1.08;
        eyeR.scale.y = 1.08;
        armL.rotation.z = -0.28;
        armR.rotation.z = 0.58 + sway * 0.08 + perk;
        armR.rotation.x = -0.45;
        dots.visible = true;
        dots.position.y = 1.3 + Math.sin(t * 2.4 + phase) * 0.035 * amp;
        dots.children.forEach((child, i) => {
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
        anim.position.y = bounce * 0.02 * amp;
        chassis.rotation.x = 0.12 + Math.sin(t * 6.5 + phase) * 0.025 * amp;
        chassis.rotation.z = Math.sin(t * 3.25 + phase) * 0.02 * amp;
        chassis.scale.set(1, 1 + bounce * 0.015 * amp, 1);
        eyeL.scale.y = 0.62;
        eyeR.scale.y = 0.62;
        armL.rotation.x = -0.85 + tap * 0.36 * amp;
        armR.rotation.x = -0.85 - tap * 0.36 * amp;
        armL.rotation.z = -0.35;
        armR.rotation.z = 0.35;
        face.position.y = 0.385;
        break;
      }
      case 'waiting': {
        const hop = Math.abs(Math.sin(t * 4.4 + phase));
        anim.position.y = hop * 0.13 * amp;
        const land = 1 - hop;
        chassis.scale.set(1 + land * 0.06 * amp, 1 - land * 0.05 * amp, 1 + land * 0.06 * amp);
        chassis.rotation.z = Math.sin(t * 2.2 + phase) * 0.05 * amp;
        eyeL.scale.y = 1.15;
        eyeR.scale.y = 1.15;
        armL.rotation.z = -0.75 - Math.sin(t * 4.4 + phase) * 0.15 * amp;
        armR.rotation.z = 0.75 + Math.sin(t * 4.4 + phase) * 0.15 * amp;
        bang.visible = true;
        bangMat.color.setHex(0xf2b84b);
        bang.position.y = 1.31 + Math.sin(t * 4.4 + phase) * 0.05 * amp;
        bang.rotation.z = Math.sin(t * 3 + phase) * 0.12 * amp;
        break;
      }
      case 'error': {
        const shake = Math.sin(t * 24 + phase);
        anim.position.x = shake * 0.035 * amp;
        anim.position.y = Math.abs(Math.sin(t * 8 + phase)) * 0.02 * amp;
        anim.rotation.z = Math.sin(t * 17 + phase) * 0.08 * amp;
        eyeL.scale.y = 0.3;
        eyeR.scale.y = 0.3;
        eyeL.rotation.z = 0.35;
        eyeR.rotation.z = -0.35;
        armL.rotation.z = -0.9 + shake * 0.15 * amp;
        armR.rotation.z = 0.9 + shake * 0.15 * amp;
        bang.visible = true;
        bangMat.color.setHex(0xff6b6b);
        bang.position.y = 1.31 + Math.sin(t * 6 + phase) * 0.03 * amp;
        bang.rotation.z = 0.2 + shake * 0.16 * amp;
        break;
      }
      case 'idle':
      default: {
        const breath = Math.sin(t * 1.5 + phase);
        anim.position.y = breath * 0.012 * amp;
        chassis.scale.set(1 - breath * 0.012 * amp, 1 + breath * 0.02 * amp, 1 - breath * 0.012 * amp);
        face.position.x = Math.sin(t * 0.4 + phase) * 0.035 * amp;
        armL.rotation.z = -0.18 - breath * 0.04 * amp - perk;
        armR.rotation.z = 0.18 - breath * 0.04 * amp + perk;
        const blinkCycle = (t + phase * 1.3) % 4.6;
        const blink = reducedMotion ? 0 : blinkCycle < 0.13 ? Math.sin((blinkCycle / 0.13) * Math.PI) : 0;
        const eyeScale = 1 - blink * 0.88;
        eyeL.scale.y = eyeScale;
        eyeR.scale.y = eyeScale;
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
