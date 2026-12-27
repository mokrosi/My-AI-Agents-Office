import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DEPARTMENTS, departmentColor } from '../departments.ts';
import { POD_ZONES, ROOM } from './layout.ts';
import { makePosterTexture, makeSkyTexture, makeWhiteboardTexture, makeWoodTexture } from './textures.ts';

type Mat = THREE.MeshStandardMaterial;

/**
 * Builds the isometric single-room HQ: wooden floor, two cut-away walls with sunset windows, door,
 * whiteboard, clock, pod rugs, meeting nook, lounge, plants, server rack and coffee bar.
 * Returns a tiny per-frame update for blinking LEDs and twinkling fairy lights.
 */
export function buildRoom(scene: THREE.Scene): (time: number) => void {
  const wood = makeWoodTexture();
  const skyTex = makeSkyTexture();
  const whiteboardTex = makeWhiteboardTexture();
  const posterTex = makePosterTexture();

  const std = (color: number, roughness = 0.8, metalness = 0, extra: Partial<Mat> = {}): Mat =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  const mats = {
    floor: new THREE.MeshStandardMaterial({ map: wood, color: 0xffffff, roughness: 0.74 }),
    base: std(0x181420, 0.92),
    wall: std(0xc9b7a2, 0.96),
    wallTrim: std(0xe9dcc9, 0.9),
    wainscot: std(0x6a5346, 0.85),
    frame: std(0x3c2e2b, 0.7),
    doorWood: std(0x8a5a3c, 0.72),
    doorPanel: std(0x7a4d33, 0.75),
    frosted: std(0xffe9c9, 0.45, 0, { emissive: new THREE.Color(0xffc27a), emissiveIntensity: 0.65 }),
    deskWood: std(0xcb9863, 0.68),
    deskWoodDark: std(0x95683f, 0.74),
    counter: std(0xe6dccb, 0.55),
    metal: std(0x2b3240, 0.5, 0.55),
    black: std(0x15171f, 0.62, 0.1),
    cream: std(0xf3ebdc, 0.7),
    clay: std(0xd97757, 0.7),
    mustard: std(0xdba541, 0.65),
    sofa: std(0x3d6a6b, 0.92),
    sofaDark: std(0x2f5556, 0.92),
    sofaLt: std(0x4a7b7c, 0.92),
    chairFabric: std(0x5b3c54, 0.9),
    pot: std(0xa9664b, 0.8),
    soil: std(0x3b2a22, 0.95),
    leafA: std(0x4f8a4b, 0.86),
    leafB: std(0x6e9f58, 0.86),
    leafC: std(0x3f7347, 0.86),
    brass: std(0xd9a441, 0.35, 0.65),
    rugBorder: std(0x3d5d68, 0.92),
    rugTeal: std(0x27404a, 0.95),
    loungeBorder: std(0x70495e, 0.92),
    loungeRug: std(0x553a4b, 0.95),
    laptop: std(0x9aa3b2, 0.42, 0.45),
    laptopLid: std(0x262c3a, 0.55, 0.25),
    printer: std(0xd4d8df, 0.6, 0.1),
    doormat: std(0x7d4a3d, 0.95),
    shade: std(0xf5d9ae, 0.6, 0, { emissive: new THREE.Color(0xffc27a), emissiveIntensity: 0.5 }),
  };

  const glassMat = new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false });
  const whiteboardMat = new THREE.MeshBasicMaterial({ map: whiteboardTex, toneMapped: false, color: 0xe9e6df });
  const posterMat = new THREE.MeshBasicMaterial({ map: posterTex, toneMapped: false });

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

  // ---------- Floor platform & walls ----------
  const floor = new THREE.Mesh(new RoundedBoxGeometry(ROOM.halfW * 2 + 0.7, 0.56, ROOM.halfD * 2 + 0.7, 5, 0.22), mats.floor);
  floor.position.set(0, -0.28, 0);
  floor.receiveShadow = true;
  root.add(floor);

  const plinth = new THREE.Mesh(new RoundedBoxGeometry(ROOM.halfW * 2 + 1.4, 0.32, ROOM.halfD * 2 + 1.4, 4, 0.2), mats.base);
  plinth.position.set(0, -0.72, 0);
  root.add(plinth);

  root.add(box(ROOM.halfW * 2 + 0.74, ROOM.wallH, 0.36, mats.wall, 0, ROOM.wallH / 2, -ROOM.halfD - 0.18, 0.05));
  root.add(box(0.36, ROOM.wallH, ROOM.halfD * 2 + 0.36, mats.wall, -ROOM.halfW - 0.18, ROOM.wallH / 2, 0, 0.05));
  root.add(box(ROOM.halfW * 2 + 0.9, 0.16, 0.52, mats.wallTrim, 0, ROOM.wallH + 0.07, -ROOM.halfD - 0.16, 0.05));
  root.add(box(0.52, 0.16, ROOM.halfD * 2 + 0.54, mats.wallTrim, -ROOM.halfW - 0.16, ROOM.wallH + 0.07, 0, 0.05));
  root.add(box(ROOM.halfW * 2 + 0.66, 0.3, 0.09, mats.wainscot, 0, 0.15, -ROOM.halfD + 0.045, 0.02, false));
  root.add(box(0.09, 0.3, ROOM.halfD * 2 + 0.2, mats.wainscot, -ROOM.halfW + 0.045, 0.15, 0, 0.02, false));

  // ---------- Windows ----------
  function addWindow(wall: 'back' | 'left', along: number, y: number, width: number, height: number, panes: number): void {
    const g = new THREE.Group();
    if (wall === 'back') g.position.set(along, y, -ROOM.halfD);
    else {
      g.position.set(-ROOM.halfW, y, along);
      g.rotation.y = Math.PI / 2;
    }
    g.add(box(width + 0.28, height + 0.28, 0.16, mats.frame, 0, 0, -0.02, 0.04, false));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.06, height - 0.06), glassMat);
    glass.position.set(0, 0, 0.072);
    g.add(glass);
    for (let i = 1; i < panes; i++) {
      const x = -width / 2 + (width * i) / panes;
      g.add(box(0.085, height, 0.1, mats.frame, x, 0, 0.08, 0.015, false));
    }
    g.add(box(width, 0.075, 0.1, mats.frame, 0, height * 0.18, 0.08, 0.015, false));
    g.add(box(width + 0.4, 0.12, 0.36, mats.deskWood, 0, -height / 2 - 0.2, 0.14, 0.03));
    root.add(g);
  }
  addWindow('back', -11.1, 3.65, 7.4, 2.7, 4);
  addWindow('back', -2.4, 3.65, 7.4, 2.7, 4);
  addWindow('left', -4.0, 3.65, 5.2, 2.7, 3);
  addWindow('left', 7.0, 3.75, 4.2, 2.45, 3);

  // ---------- Door ----------
  const door = new THREE.Group();
  door.position.set(2.6, 0, -ROOM.halfD);
  door.add(box(2.02, 3.58, 0.2, mats.frame, 0, 1.79, 0.02, 0.05));
  door.add(box(1.62, 3.24, 0.12, mats.doorWood, 0, 1.62, 0.09, 0.035));
  door.add(box(0.62, 0.82, 0.035, mats.doorPanel, -0.34, 0.72, 0.16, 0.03, false));
  door.add(box(0.62, 0.82, 0.035, mats.doorPanel, 0.34, 0.72, 0.16, 0.03, false));
  door.add(box(0.8, 1.16, 0.04, mats.frosted, 0, 2.2, 0.158, 0.04, false));
  door.add(box(0.98, 1.34, 0.05, mats.frame, 0, 2.2, 0.14, 0.04, false));
  door.add(box(0.74, 1.1, 0.03, mats.frosted, 0, 2.2, 0.17, 0.03, false));
  door.add(box(0.06, 0.34, 0.08, mats.brass, 0.56, 1.38, 0.19, 0.02));
  root.add(door);
  root.add(box(1.75, 0.03, 0.8, mats.doormat, 2.6, 0.016, -9.15, 0.015, false));

  // ---------- Whiteboard ----------
  const wb = new THREE.Group();
  wb.position.set(7.95, 3.35, -ROOM.halfD);
  wb.add(box(5.45, 2.35, 0.1, mats.frame, 0, 0, 0.02, 0.04));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(5.12, 2.04), whiteboardMat);
  board.position.set(0, 0, 0.08);
  wb.add(board);
  wb.add(box(3.0, 0.07, 0.18, mats.frame, 0, -1.26, 0.1, 0.02));
  wb.add(box(0.36, 0.06, 0.06, mats.clay, -0.4, -1.2, 0.12, 0.02, false));
  wb.add(box(0.36, 0.06, 0.06, std(0x4f8cff, 0.5), 0.1, -1.2, 0.12, 0.02, false));
  root.add(wb);

  // ---------- Clock ----------
  const clock = new THREE.Group();
  clock.position.set(11.6, 4.12, -ROOM.halfD);
  const rim = cyl(0.42, 0.42, 0.09, mats.frame, 0, 0, 0.03, 32, false);
  rim.rotation.x = Math.PI / 2;
  clock.add(rim);
  const face = cyl(0.35, 0.35, 0.04, mats.cream, 0, 0, 0.085, 32, false);
  face.rotation.x = Math.PI / 2;
  clock.add(face);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = box(i % 3 === 0 ? 0.035 : 0.02, i % 3 === 0 ? 0.1 : 0.06, 0.01, mats.frame, Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0.11, 0, false);
    tick.rotation.z = -a;
    clock.add(tick);
  }
  const hourHand = box(0.045, 0.19, 0.014, mats.frame, 0, 0.07, 0.12, 0.01, false);
  hourHand.rotation.z = 0.95;
  hourHand.position.set(Math.sin(-0.95) * 0.09, Math.cos(0.95) * 0.09, 0.12);
  clock.add(hourHand);
  const minHand = box(0.032, 0.27, 0.014, mats.frame, 0, 0, 0.13, 0.01, false);
  minHand.rotation.z = -1.15;
  minHand.position.set(Math.sin(1.15) * 0.12, Math.cos(1.15) * 0.12, 0.13);
  clock.add(minHand);
  clock.add(cyl(0.035, 0.035, 0.03, mats.clay, 0, 0, 0.145, 16, false));
  root.add(clock);

  // ---------- Poster ----------
  const poster = new THREE.Group();
  poster.position.set(13.55, 3.75, -ROOM.halfD);
  poster.add(box(1.5, 1.84, 0.09, mats.frame, 0, 0, 0.02, 0.03));
  const posterArt = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.64), posterMat);
  posterArt.position.set(0, 0, 0.075);
  poster.add(posterArt);
  root.add(poster);

  // ---------- Coffee bar & printer (back wall, right corner) ----------
  const coffee = new THREE.Group();
  coffee.position.set(12.7, 0, -9.25);
  coffee.add(box(2.75, 0.84, 0.62, mats.deskWoodDark, 0, 0.44, 0, 0.05));
  coffee.add(box(2.9, 0.1, 0.72, mats.counter, 0, 0.91, 0, 0.03));
  coffee.add(box(0.04, 0.62, 0.03, mats.frame, -0.46, 0.42, 0.32, 0.015, false));
  coffee.add(box(0.04, 0.62, 0.03, mats.frame, 0.46, 0.42, 0.32, 0.015, false));
  coffee.add(box(0.22, 0.035, 0.05, mats.brass, -0.3, 0.52, 0.34, 0.015, false));
  coffee.add(box(0.22, 0.035, 0.05, mats.brass, 0.3, 0.52, 0.34, 0.015, false));
  coffee.add(box(0.58, 0.64, 0.44, mats.metal, -0.74, 1.28, -0.04, 0.05));
  coffee.add(box(0.62, 0.08, 0.48, mats.black, -0.74, 1.63, -0.04, 0.03));
  coffee.add(box(0.44, 0.1, 0.06, mats.cream, -0.74, 1.48, 0.2, 0.02, false));
  coffee.add(box(0.16, 0.06, 0.05, mats.black, -0.55, 1.2, 0.2, 0.02, false));
  const ledRed = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff6b6b, toneMapped: false }));
  ledRed.position.set(-0.5, 1.37, 0.2);
  coffee.add(ledRed);
  for (let i = 0; i < 3; i++) {
    const mugMat = i === 0 ? mats.cream : i === 1 ? mats.clay : mats.mustard;
    coffee.add(cyl(0.085, 0.075, 0.15, mugMat, 0.3 + i * 0.28, 1.04, 0.04, 16));
  }
  coffee.add(cyl(0.15, 0.12, 0.22, mats.pot, 1.12, 1.08, -0.05, 14));
  const miniLeaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 1), mats.leafB);
  miniLeaf.position.set(1.12, 1.32, -0.05);
  miniLeaf.scale.set(1, 0.85, 1);
  miniLeaf.castShadow = true;
  coffee.add(miniLeaf);
  root.add(coffee);

  root.add(box(1.15, 0.62, 0.68, mats.deskWoodDark, 14.85, 0.31, -9.05, 0.05));
  const printer = new THREE.Group();
  printer.position.set(14.85, 0.62, -9.05);
  printer.add(box(0.92, 0.5, 0.58, mats.printer, 0, 0.28, 0, 0.06));
  printer.add(box(0.62, 0.04, 0.34, mats.cream, 0, 0.08, 0.3, 0.02, false));
  printer.add(box(0.7, 0.05, 0.4, mats.printer, 0, 0.56, -0.02, 0.03));
  printer.add(box(0.42, 0.13, 0.03, mats.black, 0, 0.42, 0.29, 0.015, false));
  root.add(printer);

  // ---------- Left wall: server rack ----------
  const rack = new THREE.Group();
  rack.position.set(-15.28, 0, 1.55);
  rack.add(box(0.86, 2.1, 1.14, mats.metal, 0, 1.05, 0, 0.06));
  rack.add(box(0.05, 1.9, 0.96, mats.black, 0.42, 1.05, 0, 0.02, false));
  const rackLeds: { mesh: THREE.Mesh; phase: number; speed: number }[] = [];
  const ledMats = [
    new THREE.MeshBasicMaterial({ color: 0x4fe08f, toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: 0xffbf5a, toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: 0x6fa8ff, toneMapped: false }),
  ];
  const ledGeo = new THREE.BoxGeometry(0.03, 0.06, 0.09);
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 4; col++) {
      const led = new THREE.Mesh(ledGeo, ledMats[(row + col) % 3] ?? ledMats[0]!);
      led.position.set(0.45, 0.32 + row * 0.165, -0.32 + col * 0.2);
      rack.add(led);
      rackLeds.push({ mesh: led, phase: row * 0.7 + col * 1.3, speed: 2.2 + ((row + col) % 4) * 0.9 });
    }
  }
  root.add(rack);

  // ---------- Fairy lights along the back wall ----------
  const twinkleMats = [
    new THREE.MeshBasicMaterial({ color: 0xffd58a, toneMapped: false, transparent: true }),
    new THREE.MeshBasicMaterial({ color: 0xffb598, toneMapped: false, transparent: true }),
    new THREE.MeshBasicMaterial({ color: 0xfff1cf, toneMapped: false, transparent: true }),
  ];
  const bulbGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const bulbSpans: [number, number][] = [
    [-15.0, 1.7],
    [4.0, 15.2],
  ];
  let bulbIdx = 0;
  for (const [from, to] of bulbSpans) {
    const count = Math.round((to - from) / 0.82);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const x = from + (to - from) * t;
      const sag = Math.sin(t * Math.PI) * 0.42;
      const bulb = new THREE.Mesh(bulbGeo, twinkleMats[bulbIdx % twinkleMats.length] ?? twinkleMats[0]!);
      bulb.position.set(x, 5.32 - sag, -ROOM.halfD + 0.24);
      root.add(bulb);
      bulbIdx++;
    }
  }

  // ---------- Pod rugs (colour-coded zones inside the single room) ----------
  for (const zone of POD_ZONES) {
    const dept = DEPARTMENTS.find((d) => d.id === zone.id);
    const color = new THREE.Color(dept ? departmentColor(dept.id) : '#8899aa');
    const tinted = color.clone().lerp(new THREE.Color(0x2a303d), 0.62);
    const borderMat = std(tinted.getHex(), 0.95);
    const fillMat = std(color.clone().lerp(new THREE.Color(0x2f3441), 0.88).getHex(), 0.97);
    const border = box(zone.w + 0.16, 0.03, zone.d + 0.16, borderMat, zone.cx, 0.014, zone.cz, 0.05, false);
    const mat = box(zone.w, 0.035, zone.d, fillMat, zone.cx, 0.03, zone.cz, 0.06, false);
    root.add(border, mat);
  }

  // ---------- Lounge (left wall, front) ----------
  root.add(box(3.25, 0.03, 4.05, mats.loungeBorder, -14.35, 0.015, 6.5, 0.06, false));
  root.add(box(3.0, 0.04, 3.8, mats.loungeRug, -14.35, 0.032, 6.5, 0.07, false));
  const sofa = new THREE.Group();
  sofa.position.set(-15.1, 0, 6.5);
  sofa.add(box(1.12, 0.42, 3.25, mats.sofa, 0, 0.34, 0, 0.1));
  sofa.add(box(0.3, 0.82, 3.25, mats.sofaDark, -0.48, 0.74, 0, 0.1));
  sofa.add(box(1.12, 0.6, 0.28, mats.sofaDark, 0, 0.52, 1.6, 0.08));
  sofa.add(box(1.12, 0.6, 0.28, mats.sofaDark, 0, 0.52, -1.6, 0.08));
  for (let i = 0; i < 3; i++) sofa.add(box(0.92, 0.16, 0.98, mats.sofaLt, 0.04, 0.61, (i - 1) * 1.03, 0.07));
  const pillowA = box(0.16, 0.42, 0.42, mats.clay, -0.3, 0.88, -1.0, 0.07);
  pillowA.rotation.x = 0.12;
  const pillowB = box(0.16, 0.4, 0.4, mats.mustard, -0.3, 0.86, 1.05, 0.07);
  pillowB.rotation.x = -0.1;
  sofa.add(pillowA, pillowB);
  root.add(sofa);
  // Floor lamp
  root.add(cyl(0.22, 0.26, 0.05, mats.metal, -15.15, 0.03, 4.15, 20));
  root.add(cyl(0.035, 0.035, 2.2, mats.brass, -15.15, 1.12, 4.15, 12));
  root.add(cyl(0.2, 0.38, 0.42, mats.shade, -15.15, 2.28, 4.15, 22));
  const lampLight = new THREE.PointLight(0xffc78a, 5.5, 7, 2);
  lampLight.position.set(-14.9, 2.1, 4.15);
  root.add(lampLight);

  // ---------- Meeting nook (centre) ----------
  const mx = 0.2;
  const mz = 4.3;
  root.add(box(7.5, 0.03, 6.65, mats.rugBorder, mx, 0.015, mz, 0.07, false));
  root.add(box(7.2, 0.035, 6.35, mats.rugTeal, mx, 0.034, mz, 0.08, false));
  root.add(cyl(1.55, 1.55, 0.1, mats.deskWood, mx, 0.85, mz, 44));
  root.add(cyl(0.2, 0.3, 0.78, mats.metal, mx, 0.43, mz, 20));
  root.add(cyl(0.72, 0.8, 0.06, mats.metal, mx, 0.05, mz, 30));
  // Chairs around the table
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const chair = new THREE.Group();
    chair.position.set(mx + Math.cos(a) * 2.3, 0, mz + Math.sin(a) * 2.3);
    chair.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    chair.add(box(0.64, 0.1, 0.64, mats.chairFabric, 0, 0.5, 0, 0.05));
    chair.add(box(0.64, 0.56, 0.1, mats.chairFabric, 0, 0.79, -0.29, 0.04));
    for (const [lx, lz] of [
      [-0.25, -0.25],
      [0.25, -0.25],
      [-0.25, 0.25],
      [0.25, 0.25],
    ] as [number, number][]) {
      chair.add(box(0.055, 0.5, 0.055, mats.metal, lx, 0.25, lz, 0, true));
    }
    root.add(chair);
  }
  // Laptops, mugs and a succulent on the table
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x9db8ff, toneMapped: false });
  const tableTop = 0.9;
  const laptopSpots: [number, number, number][] = [
    [mx - 0.58, mz + 0.55, 0.22],
    [mx + 0.6, mz + 0.3, -0.28],
    [mx - 0.05, mz - 0.62, 2.9],
  ];
  for (const [lx, lz, rot] of laptopSpots) {
    const lap = new THREE.Group();
    lap.position.set(lx, tableTop, lz);
    lap.rotation.y = rot;
    lap.add(box(0.6, 0.03, 0.4, mats.laptop, 0, 0.02, 0, 0.015));
    const lid = new THREE.Group();
    lid.position.set(0, 0.035, -0.2);
    lid.rotation.x = -0.32;
    lid.add(box(0.6, 0.38, 0.025, mats.laptopLid, 0, 0.19, 0, 0.012));
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.3), screenMat);
    glow.position.set(0, 0.19, 0.016);
    lid.add(glow);
    lap.add(lid);
    root.add(lap);
  }
  root.add(cyl(0.075, 0.065, 0.13, mats.clay, mx + 0.15, tableTop + 0.065, mz + 1.0, 14));
  root.add(cyl(0.075, 0.065, 0.13, mats.cream, mx - 1.0, tableTop + 0.065, mz + 0.15, 14));
  root.add(cyl(0.17, 0.14, 0.2, mats.pot, mx + 1.0, tableTop + 0.1, mz - 0.35, 16));
  const succ = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), mats.leafB);
  succ.position.set(mx + 1.0, tableTop + 0.33, mz - 0.35);
  succ.scale.set(1, 0.8, 1);
  succ.castShadow = true;
  root.add(succ);

  // ---------- Plants ----------
  function addPlant(x: number, z: number, scale: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    g.add(cyl(0.36, 0.28, 0.52, mats.pot, 0, 0.26, 0, 18));
    g.add(cyl(0.3, 0.3, 0.04, mats.soil, 0, 0.52, 0, 16, false));
    g.add(cyl(0.055, 0.07, 0.9, mats.deskWoodDark, 0, 0.95, 0, 10));
    const blobs: [number, number, number, number, THREE.Material][] = [
      [0, 1.62, 0, 0.55, mats.leafA],
      [0.36, 1.38, 0.12, 0.4, mats.leafB],
      [-0.34, 1.34, -0.1, 0.38, mats.leafC],
      [0.12, 1.3, -0.36, 0.36, mats.leafB],
      [-0.14, 1.9, 0.16, 0.36, mats.leafB],
      [0.22, 1.72, -0.2, 0.32, mats.leafA],
    ];
    for (const [bx, by, bz, r, mat] of blobs) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat);
      leaf.position.set(bx, by, bz);
      leaf.scale.set(1, 0.86, 1);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      g.add(leaf);
    }
    root.add(g);
  }
  addPlant(-15.25, -8.55, 1.08);
  addPlant(15.25, -6.0, 1.0);
  addPlant(15.1, 8.5, 1.12);
  addPlant(-4.6, 8.7, 0.95);
  addPlant(4.85, 8.65, 1.0);
  addPlant(-5.15, -8.6, 0.85);

  // A small side plant / book stack on the front-right edge keeps the open corner alive.
  root.add(box(0.9, 0.12, 0.62, mats.clay, 14.7, 0.06, 4.6, 0.05));
  root.add(box(0.76, 0.12, 0.54, mats.mustard, 14.72, 0.18, 4.62, 0.05));
  root.add(box(0.64, 0.12, 0.46, mats.chairFabric, 14.7, 0.3, 4.6, 0.05));

  // ---------- Lighting ----------
  scene.add(new THREE.HemisphereLight(0xffe9d2, 0x2a2438, 1.05));
  const sun = new THREE.DirectionalLight(0xffd3a4, 2.2);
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
  const fill = new THREE.DirectionalLight(0x8fb3ff, 0.5);
  fill.position.set(-16, 11, 9);
  scene.add(fill);
  const windowGlow = new THREE.DirectionalLight(0xffb27a, 0.32);
  windowGlow.position.set(-4, 8, -16);
  scene.add(windowGlow);

  return (time: number): void => {
    for (const led of rackLeds) {
      led.mesh.visible = Math.sin(time * led.speed + led.phase) > -0.3;
    }
    for (let i = 0; i < twinkleMats.length; i++) {
      const mat = twinkleMats[i];
      if (mat) mat.opacity = 0.72 + 0.28 * Math.sin(time * 1.5 + i * 2.1);
    }
  };
}
