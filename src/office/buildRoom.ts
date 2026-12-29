import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DEPARTMENTS, departmentColor } from '../departments.ts';
import type { BoardData } from './board.ts';
import { POD_ZONES, ROOM } from './layout.ts';
import { BOARD_SIZE, drawBoard, makeFloorTexture, makeSignTexture, makeSkyTexture } from './textures.ts';

type Mat = THREE.MeshStandardMaterial;

export interface RoomHandle {
  /** Per-frame animation (server rack LEDs). */
  update: (time: number) => void;
  /** Redraws the video wall. */
  setBoard: (data: BoardData) => void;
}

/**
 * Builds the isometric company HQ: tiled floor, two cut-away walls with a city curtain wall, a live
 * video wall, pod carpets, glass boardroom, glass server room, reception and pantry.
 */
export function buildRoom(scene: THREE.Scene, officeName: string): RoomHandle {
  const std = (color: number, roughness = 0.8, metalness = 0, extra: Partial<Mat> = {}): Mat =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  const mats = {
    floor: new THREE.MeshStandardMaterial({ map: makeFloorTexture(), roughness: 0.86 }),
    base: std(0x14161b, 0.9),
    wall: std(0xd9dadd, 0.95),
    feature: std(0x2a2e37, 0.8),
    trim: std(0x20232a, 0.55, 0.4),
    white: std(0xeef0f3, 0.5, 0.05),
    graphite: std(0x2c313a, 0.55, 0.3),
    metal: std(0x8b929d, 0.35, 0.75),
    black: std(0x14161c, 0.55, 0.2),
    chair: std(0x23262e, 0.85),
    accent: std(0xe8936b, 0.6),
    planter: std(0x262a32, 0.6, 0.2),
    leaf: std(0x3f7a52, 0.86),
    leafLight: std(0x5a9a63, 0.86),
    glass: std(0xbfdcff, 0.08, 0.2, { transparent: true, opacity: 0.16, depthWrite: false }),
  };

  const skyMat = new THREE.MeshBasicMaterial({ map: makeSkyTexture(), toneMapped: false });
  const signMat = new THREE.MeshBasicMaterial({ map: makeSignTexture(officeName), toneMapped: false });

  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = BOARD_SIZE.width;
  boardCanvas.height = BOARD_SIZE.height;
  const boardCtx = boardCanvas.getContext('2d');
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 8;
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false });

  const root = new THREE.Group();
  root.name = 'hq-room';
  scene.add(root);

  function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, radius = 0, cast = true, receive = true): THREE.Mesh {
    const geo = radius > 0 ? new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, Math.min(w, h, d) * 0.48)) : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }

  function cyl(rTop: number, rBottom: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 20, cast = true): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    return mesh;
  }

  function plane(w: number, h: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    return mesh;
  }

  /** A group mounted on the back or left wall; local +z points into the room. */
  function onWall(wall: 'back' | 'left', along: number, y: number): THREE.Group {
    const g = new THREE.Group();
    if (wall === 'back') g.position.set(along, y, -ROOM.halfD);
    else {
      g.position.set(-ROOM.halfW, y, along);
      g.rotation.y = Math.PI / 2;
    }
    root.add(g);
    return g;
  }

  // ---------- Floor platform & walls ----------
  const floor = new THREE.Mesh(new THREE.BoxGeometry(ROOM.halfW * 2 + 0.7, 0.56, ROOM.halfD * 2 + 0.7), mats.floor);
  floor.position.set(0, -0.28, 0);
  floor.receiveShadow = true;
  root.add(floor);
  root.add(box(ROOM.halfW * 2 + 1.4, 0.32, ROOM.halfD * 2 + 1.4, mats.base, 0, -0.72, 0, 0.12, false));

  root.add(box(ROOM.halfW * 2 + 0.74, ROOM.wallH, 0.36, mats.wall, 0, ROOM.wallH / 2, -ROOM.halfD - 0.18, 0.02));
  root.add(box(0.36, ROOM.wallH, ROOM.halfD * 2 + 0.36, mats.wall, -ROOM.halfW - 0.18, ROOM.wallH / 2, 0, 0.02));
  root.add(box(ROOM.halfW * 2 + 0.9, 0.14, 0.5, mats.trim, 0, ROOM.wallH + 0.06, -ROOM.halfD - 0.17, 0.03));
  root.add(box(0.5, 0.14, ROOM.halfD * 2 + 0.52, mats.trim, -ROOM.halfW - 0.17, ROOM.wallH + 0.06, 0, 0.03));
  root.add(box(ROOM.halfW * 2 + 0.66, 0.16, 0.08, mats.trim, 0, 0.08, -ROOM.halfD + 0.04, 0, false));
  root.add(box(0.08, 0.16, ROOM.halfD * 2 + 0.2, mats.trim, -ROOM.halfW + 0.04, 0.08, 0, 0, false));

  // ---------- Curtain wall ----------
  function addGlazing(wall: 'back' | 'left', along: number, width: number, bays: number): void {
    const height = 4.5;
    const g = onWall(wall, along, 2.82);
    g.add(box(width + 0.16, height + 0.16, 0.08, mats.trim, 0, 0, 0, 0, false));
    g.add(plane(width, height, skyMat, 0, 0, 0.05));
    for (let i = 0; i <= bays; i++) g.add(box(0.07, height, 0.1, mats.trim, -width / 2 + (width * i) / bays, 0, 0.08, 0, false));
    g.add(box(width, 0.07, 0.1, mats.trim, 0, height * 0.24, 0.08, 0, false));
  }
  addGlazing('back', -11.25, 8.6, 5);
  addGlazing('back', 11.25, 8.6, 5);
  addGlazing('left', -4.9, 8.8, 5);

  // ---------- Video wall ----------
  const video = onWall('back', 0, 3.3);
  video.add(box(13.2, 4.2, 0.08, mats.feature, 0, -0.1, 0, 0, false));
  video.add(box(12.6, 3.74, 0.16, mats.black, 0, 0, 0.08, 0.04, false));
  video.add(plane(12.4, 3.6, boardMat, 0, 0, 0.17));
  video.add(box(12.6, 0.05, 0.1, mats.accent, 0, -2.02, 0.08, 0, false));

  // ---------- Glass server room (left wall) ----------
  const ledMats = [0x4fe08f, 0xffbf5a, 0x6fa8ff].map((color) => new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const ledGeo = new THREE.BoxGeometry(0.03, 0.05, 0.1);
  const rackLeds: { mesh: THREE.Mesh; phase: number; speed: number }[] = [];
  for (let r = 0; r < 3; r++) {
    const z = 0.55 + r * 1.2;
    root.add(box(0.86, 2.3, 1.04, mats.graphite, -15.45, 1.15, z, 0.04));
    root.add(box(0.04, 2.1, 0.9, mats.black, -15.0, 1.15, z, 0, false));
    for (let row = 0; row < 11; row++) {
      for (let col = 0; col < 3; col++) {
        const led = new THREE.Mesh(ledGeo, ledMats[(row + col + r) % ledMats.length]);
        led.position.set(-14.97, 0.3 + row * 0.17, z - 0.24 + col * 0.24);
        root.add(led);
        rackLeds.push({ mesh: led, phase: row * 0.7 + col * 1.3 + r, speed: 2.2 + ((row + col) % 4) * 0.9 });
      }
    }
  }
  function glassWall(x: number, z: number, length: number, axis: 'x' | 'z', height: number): void {
    const w = axis === 'x' ? length : 0.05;
    const d = axis === 'z' ? length : 0.05;
    root.add(box(w, height, d, mats.glass, x, height / 2, z, 0, false, false));
    root.add(box(axis === 'x' ? length : 0.09, 0.07, axis === 'z' ? length : 0.09, mats.trim, x, height, z, 0, false));
    const posts = Math.max(1, Math.round(length / 1.6));
    for (let i = 0; i <= posts; i++) {
      const o = -length / 2 + (length * i) / posts;
      root.add(box(0.07, height, 0.07, mats.trim, x + (axis === 'x' ? o : 0), height / 2, z + (axis === 'z' ? o : 0), 0, false));
    }
  }
  glassWall(-14.1, 1.75, 3.8, 'z', 2.6);
  glassWall(-15.05, -0.15, 1.9, 'x', 2.6);
  glassWall(-15.05, 3.65, 1.9, 'x', 2.6);

  // ---------- Reception (left wall, front) ----------
  const sign = onWall('left', 7.0, 3.1);
  sign.add(box(5.2, 1.3, 0.1, mats.black, 0, 0, 0.02, 0.03, false));
  sign.add(plane(5.0, 1.07, signMat, 0, 0, 0.08));
  root.add(box(0.9, 1.06, 3.4, mats.white, -13.9, 0.53, 7.0, 0.08));
  root.add(box(1.06, 0.08, 3.56, mats.graphite, -13.9, 1.1, 7.0, 0.03));
  root.add(box(0.04, 0.1, 3.0, mats.accent, -13.43, 0.3, 7.0, 0, false));
  root.add(box(0.06, 0.34, 0.56, mats.black, -14.0, 1.38, 6.4, 0.02));

  // ---------- Glass boardroom (centre) ----------
  const mx = 0.2;
  const mz = 4.3;
  root.add(box(7.4, 0.04, 6.4, mats.graphite, mx, 0.02, mz, 0.02, false));
  glassWall(mx, mz - 3.2, 7.4, 'x', 1.7);
  glassWall(mx - 3.7, mz, 6.4, 'z', 1.7);
  glassWall(mx + 3.7, mz, 6.4, 'z', 1.7);
  root.add(box(4.4, 0.1, 1.7, mats.white, mx, 0.86, mz, 0.05));
  for (const dx of [-1.5, 1.5]) root.add(box(0.2, 0.8, 0.9, mats.graphite, mx + dx, 0.42, mz, 0.04));
  function addChair(x: number, z: number, facing: number): void {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = facing;
    chair.add(box(0.6, 0.12, 0.58, mats.chair, 0, 0.55, 0, 0.05));
    chair.add(box(0.56, 0.66, 0.1, mats.chair, 0, 0.98, -0.28, 0.05));
    chair.add(cyl(0.04, 0.04, 0.46, mats.metal, 0, 0.27, 0, 8));
    chair.add(cyl(0.3, 0.32, 0.05, mats.metal, 0, 0.06, 0, 5));
    root.add(chair);
  }
  for (const dx of [-1.45, 0, 1.45]) {
    addChair(mx + dx, mz - 1.35, 0);
    addChair(mx + dx, mz + 1.35, Math.PI);
  }
  addChair(mx - 2.7, mz, Math.PI / 2);
  addChair(mx + 2.7, mz, -Math.PI / 2);
  for (const [dx, dz] of [[-1.45, -0.45], [0, 0.45], [1.45, -0.45]] as const) {
    root.add(box(0.56, 0.03, 0.38, mats.metal, mx + dx, 0.925, mz + dz, 0.01));
  }
  root.add(cyl(0.22, 0.24, 0.07, mats.black, mx, 0.945, mz, 24));

  // ---------- Phone booths (front, left of the boardroom) ----------
  for (const x of [-6.9, -5.1]) {
    root.add(box(1.5, 0.05, 1.5, mats.graphite, x, 0.025, 8.9, 0, false));
    root.add(box(1.5, 1.5, 0.1, mats.feature, x, 0.75, 8.18, 0.03));
    for (const side of [-0.73, 0.73]) glassWall(x + side, 8.9, 1.4, 'z', 1.5);
    root.add(box(0.8, 0.06, 0.36, mats.white, x, 1.0, 8.45, 0.02));
    root.add(cyl(0.22, 0.22, 0.09, mats.chair, x, 0.66, 9.05, 18));
    root.add(cyl(0.04, 0.04, 0.62, mats.metal, x, 0.33, 9.05, 8));
  }

  // ---------- Standing collaboration table (front, right of the boardroom) ----------
  root.add(box(3.2, 0.08, 1.2, mats.white, 6.5, 1.18, 8.2, 0.03));
  for (const dx of [-1.3, 1.3]) {
    root.add(box(0.1, 1.16, 0.1, mats.metal, 6.5 + dx, 0.58, 8.2));
    root.add(box(0.16, 0.05, 0.9, mats.metal, 6.5 + dx, 0.04, 8.2));
  }
  for (const dx of [-0.9, 0.1, 1.0]) {
    root.add(cyl(0.24, 0.24, 0.09, mats.chair, 6.5 + dx, 0.78, 9.25, 18));
    root.add(cyl(0.04, 0.04, 0.74, mats.metal, 6.5 + dx, 0.39, 9.25, 8));
    root.add(cyl(0.24, 0.26, 0.04, mats.metal, 6.5 + dx, 0.03, 9.25, 18));
  }
  for (const dx of [-0.6, 0.7]) root.add(box(0.56, 0.03, 0.38, mats.metal, 6.5 + dx, 1.235, 8.2, 0.01));

  // ---------- Pantry (back wall, right corner) ----------
  root.add(box(3.4, 0.9, 0.66, mats.graphite, 13.5, 0.45, -9.45, 0.03));
  root.add(box(3.5, 0.08, 0.74, mats.white, 13.5, 0.94, -9.45, 0.02));
  root.add(box(0.6, 0.62, 0.46, mats.metal, 12.5, 1.29, -9.5, 0.04));
  root.add(box(0.36, 0.08, 0.04, mats.black, 12.5, 1.46, -9.26, 0.01, false));
  for (let i = 0; i < 4; i++) root.add(cyl(0.08, 0.07, 0.15, mats.white, 13.5 + i * 0.26, 1.06, -9.4, 14));

  // ---------- Pod carpets, outlined in the pod colour ----------
  for (const zone of POD_ZONES) {
    const dept = DEPARTMENTS.find((d) => d.id === zone.id);
    const color = new THREE.Color(dept ? departmentColor(dept.id) : '#8899aa');
    const fill = std(color.clone().lerp(new THREE.Color(0x333844), 0.86).getHex(), 0.97);
    const edge = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    root.add(box(zone.w, 0.035, zone.d, fill, zone.cx, 0.02, zone.cz, 0, false));
    for (const side of [-1, 1]) {
      root.add(box(zone.w, 0.02, 0.06, edge, zone.cx, 0.045, zone.cz + (side * zone.d) / 2, 0, false, false));
      root.add(box(0.06, 0.02, zone.d, edge, zone.cx + (side * zone.w) / 2, 0.045, zone.cz, 0, false, false));
    }
  }

  // ---------- Planters ----------
  function addPlant(x: number, z: number, scale: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    g.add(box(0.62, 0.7, 0.62, mats.planter, 0, 0.35, 0, 0.04));
    for (const [bx, by, bz, r, mat] of [
      [0, 1.05, 0, 0.4, mats.leaf],
      [0.14, 1.45, -0.08, 0.3, mats.leafLight],
      [-0.1, 1.72, 0.06, 0.22, mats.leaf],
    ] as const) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
      leaf.position.set(bx, by, bz);
      leaf.castShadow = true;
      g.add(leaf);
    }
    root.add(g);
  }
  addPlant(-6.8, -9.4, 1.0);
  addPlant(6.8, -9.4, 1.0);
  addPlant(-15.4, 9.3, 1.1);
  addPlant(15.3, 9.3, 1.1);
  addPlant(15.3, -0.4, 1.0);

  // ---------- Lighting ----------
  scene.add(new THREE.HemisphereLight(0xf4f7ff, 0x3a3d47, 1.15));
  const sun = new THREE.DirectionalLight(0xfff2e2, 1.9);
  sun.position.set(13, 21, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 70;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 3;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xaac4ff, 0.55);
  fill.position.set(-16, 11, 9);
  scene.add(fill);

  return {
    update: (time: number): void => {
      for (const led of rackLeds) led.mesh.visible = Math.sin(time * led.speed + led.phase) > -0.3;
    },
    setBoard: (data: BoardData): void => {
      if (!boardCtx) return;
      drawBoard(boardCtx, data);
      boardTex.needsUpdate = true;
    },
  };
}
