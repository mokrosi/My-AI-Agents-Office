import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Agent, AgentStatus, DepartmentId } from '../../shared/types.ts';
import { DEPARTMENTS } from '../departments.ts';

interface Props {
  agents: Agent[];
  statuses: Record<string, AgentStatus>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

const POD_ORIGINS: Record<DepartmentId, [number, number]> = {
  engineering: [-10.5, -6],
  quality: [0, -6],
  review: [10.5, -6],
  devops: [-5.5, 6.5],
  maintenance: [5.5, 6.5],
};

const STATUS_COLORS: Record<string, number> = {
  idle: 0x5b667a,
  thinking: 0x4f8cff,
  working: 0x2fbf71,
  waiting: 0xf2a93b,
  error: 0xff5c5c,
};

function makeLabel(text: string, color = '#e8eefc', fontSize = 40): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const width = Math.ceil(ctx.measureText(text).width) + 36;
  canvas.width = width;
  canvas.height = fontSize + 28;
  const c = canvas.getContext('2d')!;
  c.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  c.fillStyle = 'rgba(10, 15, 28, 0.82)';
  const r = 14;
  const w = canvas.width;
  const h = canvas.height;
  c.beginPath();
  c.moveTo(r, 0);
  c.lineTo(w - r, 0);
  c.quadraticCurveTo(w, 0, w, r);
  c.lineTo(w, h - r);
  c.quadraticCurveTo(w, h, w - r, h);
  c.lineTo(r, h);
  c.quadraticCurveTo(0, h, 0, h - r);
  c.lineTo(0, r);
  c.quadraticCurveTo(0, 0, r, 0);
  c.closePath();
  c.fill();
  c.fillStyle = color;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillText(text, w / 2, h / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  const scale = 0.011;
  sprite.scale.set(w * scale, h * scale, 1);
  return sprite;
}

interface DeskRefs {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  monitorMat: THREE.MeshStandardMaterial;
  label: THREE.Sprite;
  phase: number;
  baseY: number;
}

export default function OfficeScene({ agents, statuses, selectedId, onSelect }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const statusRef = useRef(statuses);
  const selectedRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const desksRef = useRef(new Map<string, DeskRefs>());
  const rebuildRef = useRef<(() => void) | null>(null);

  statusRef.current = statuses;
  selectedRef.current = selectedId;
  onSelectRef.current = onSelect;

  // Build the scene once; desks are rebuilt when the roster changes.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0f1c);
    scene.fog = new THREE.Fog(0x0a0f1c, 42, 78);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const VIEW = 25;
    const updateSize = (): void => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      renderer.setSize(w, h, false);
      const aspect = w / h;
      camera.left = (-VIEW * aspect) / 2;
      camera.right = (VIEW * aspect) / 2;
      camera.top = VIEW / 2;
      camera.bottom = -VIEW / 2;
      camera.updateProjectionMatrix();
    };
    updateSize();

    camera.position.set(20, 22, 20);
    camera.lookAt(0, 0, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minZoom = 0.6;
    controls.maxZoom = 2.6;
    controls.minPolarAngle = 0.55;
    controls.maxPolarAngle = 1.3;
    controls.enablePan = true;
    controls.update();

    scene.add(new THREE.AmbientLight(0xbfd4ff, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(14, 26, 10);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x4f8cff, 0.6);
    fill.position.set(-16, 12, -12);
    scene.add(fill);

    // Floor
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0f1628, roughness: 0.95, metalness: 0.05 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(35, 0.3, 26), floorMat);
    floor.position.y = -0.15;
    floor.userData.floor = true;
    scene.add(floor);
    const grid = new THREE.GridHelper(34, 34, 0x1e2b47, 0x172238);
    grid.position.y = 0.01;
    scene.add(grid);

    // Pod zones
    for (const dept of DEPARTMENTS) {
      const [px, pz] = POD_ORIGINS[dept.id];
      const zone = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 0.08, 8.0),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(dept.color), transparent: true, opacity: 0.12, roughness: 1 }),
      );
      zone.position.set(px, 0.04, pz);
      zone.userData.floor = true;
      scene.add(zone);
      const edge = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(9.6, 0.1, 8.0)),
        new THREE.LineBasicMaterial({ color: new THREE.Color(dept.color), transparent: true, opacity: 0.55 }),
      );
      edge.position.copy(zone.position);
      scene.add(edge);
      const label = makeLabel(dept.label.toUpperCase(), dept.color, 46);
      label.position.set(px, 3.4, pz - 3.6);
      label.scale.multiplyScalar(1.15);
      scene.add(label);
    }

    // Central meeting area
    const table = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.12, 24), new THREE.MeshStandardMaterial({ color: 0x263248, roughness: 0.7 }));
    table.position.set(0, 0.9, 0.2);
    scene.add(table);
    const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 0.9, 12), new THREE.MeshStandardMaterial({ color: 0x1b2436 }));
    tableLeg.position.set(0, 0.45, 0.2);
    scene.add(tableLeg);

    // Server rack (devops corner)
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.8), new THREE.MeshStandardMaterial({ color: 0x1c2740, roughness: 0.5 }));
    rack.position.set(15.2, 1.0, 9.6);
    scene.add(rack);
    const rackLights = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.82), new THREE.MeshStandardMaterial({ color: 0x2fbf71, emissive: 0x2fbf71, emissiveIntensity: 1.6 }));
    rackLights.position.set(15.2, 1.55, 9.6);
    scene.add(rackLights);

    const desks = new Map<string, DeskRefs>();

    const buildDesks = (): void => {
      for (const d of desks.values()) {
        scene.remove(d.group);
        d.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
            obj.geometry?.dispose?.();
            const mat = obj.material as THREE.Material | THREE.Material[] | undefined;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat?.dispose?.();
          }
        });
      }
      desks.clear();
      const byDept = new Map<DepartmentId, Agent[]>();
      for (const dept of DEPARTMENTS) byDept.set(dept.id, []);
      for (const agent of agents) byDept.get(agent.department)?.push(agent);

      for (const dept of DEPARTMENTS) {
        const members = byDept.get(dept.id) ?? [];
        const ordered = [...members.filter((a) => a.lead), ...members.filter((a) => !a.lead)];
        const [px, pz] = POD_ORIGINS[dept.id];
        const deskPositions: [number, number][] = [
          [-3.0, -1.5],
          [0, -1.5],
          [3.0, -1.5],
          [-1.6, 1.7],
          [1.6, 1.7],
        ];
        ordered.forEach((agent, i) => {
          const [ox, oz] = deskPositions[i] ?? [0, 0];
          const x = px + ox;
          const z = pz + oz;
          const group = new THREE.Group();
          group.position.set(x, 0, z);

          const deskMat = new THREE.MeshStandardMaterial({ color: agent.lead ? 0x33415c : 0x263248, roughness: 0.65, metalness: 0.1 });
          const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 1.0), deskMat);
          top.position.set(0, 0.82, 0);
          group.add(top);
          const legMat = new THREE.MeshStandardMaterial({ color: 0x1a2336 });
          for (const lx of [-0.8, 0.8]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.9), legMat);
            leg.position.set(lx, 0.4, 0);
            group.add(leg);
          }
          const monitorMat = new THREE.MeshStandardMaterial({
            color: 0x111a2c,
            emissive: new THREE.Color(dept.color),
            emissiveIntensity: 0.25,
            roughness: 0.3,
          });
          const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.07), monitorMat);
          monitor.position.set(0, 1.25, -0.28);
          monitor.rotation.x = -0.12;
          group.add(monitor);
          const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.1), legMat);
          stand.position.set(0, 0.98, -0.3);
          group.add(stand);

          // Desk label plate on the front face
          const plate = makeLabel(agent.name, '#e8eefc', 38);
          plate.position.set(0, 0.95, 0.56);
          plate.scale.multiplyScalar(0.62);
          group.add(plate);

          // Character
          const char = new THREE.Group();
          char.position.set(0.95, 0, 1.15);
          char.rotation.y = -Math.PI / 4;
          const skin = new THREE.MeshStandardMaterial({ color: 0xf0d3b0, roughness: 0.8 });
          const shirtColor = new THREE.Color(dept.color);
          if (agent.lead) shirtColor.offsetHSL(0, 0.05, 0.08);
          const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.75 });
          const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.62, 14), shirt);
          body.position.y = 0.36;
          char.add(body);
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), skin);
          head.position.y = 0.88;
          char.add(head);
          const hair = new THREE.Mesh(
            new THREE.SphereGeometry(0.215, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
            new THREE.MeshStandardMaterial({ color: 0x1d2333, roughness: 0.9 }),
          );
          hair.position.y = 0.91;
          char.add(hair);
          if (agent.lead) {
            const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0xf2c14e, emissive: 0x6b4f0a, emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.3 }));
            crown.position.y = 1.16;
            char.add(crown);
          }
          char.traverse((obj) => {
            obj.userData.agentId = agent.id;
          });
          group.add(char);

          // Status ring on the floor around the character
          const ringMat = new THREE.MeshStandardMaterial({
            color: 0x5b667a,
            emissive: 0x5b667a,
            emissiveIntensity: 1.2,
            transparent: true,
            opacity: 0.95,
          });
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 10, 32), ringMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(0.95, 0.06, 1.15);
          ring.userData.agentId = agent.id;
          group.add(ring);

          const charLabel = makeLabel(agent.name, '#ffffff', 32);
          charLabel.position.set(0.95, 1.55, 1.15);
          charLabel.scale.multiplyScalar(0.55);
          charLabel.userData.agentId = agent.id;
          group.add(charLabel);

          scene.add(group);
          desks.set(agent.id, {
            group,
            ring,
            ringMat,
            monitorMat,
            label: charLabel,
            phase: Math.random() * Math.PI * 2,
            baseY: 0,
          });
          // Store char group for animation lookups.
          (desks.get(agent.id) as DeskRefs & { char?: THREE.Group }).char = char;
        });
      }
      desksRef.current = desks;
      applyStatuses();
    };

    const applyStatuses = (): void => {
      const statusesNow = statusRef.current;
      const selected = selectedRef.current;
      for (const [id, d] of desksRef.current) {
        const status = statusesNow[id]?.status ?? 'idle';
        const color = STATUS_COLORS[status] ?? 0x5b667a;
        d.ringMat.color.setHex(color);
        d.ringMat.emissive.setHex(color);
        d.ringMat.emissiveIntensity = status === 'idle' ? 0.6 : 1.5;
        d.monitorMat.emissiveIntensity = status === 'idle' ? 0.2 : status === 'working' ? 1.3 : status === 'thinking' ? 0.9 : 0.5;
        const char = (d as DeskRefs & { char?: THREE.Group }).char;
        if (char) char.visible = true;
        const isSelected = id === selected;
        d.ring.scale.setScalar(isSelected ? 1.35 : 1);
        d.label.material.opacity = isSelected ? 1 : 0.85;
      }
    };
    rebuildRef.current = () => {
      buildDesks();
      applyStatuses();
    };
    buildDesks();

    // Raycasting for clicks
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downAt: { x: number; y: number } | null = null;
    const onPointerDown = (e: PointerEvent): void => {
      downAt = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent): void => {
      if (!downAt) return;
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      downAt = null;
      if (moved > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          const id = obj.userData?.agentId as string | undefined;
          if (id) {
            onSelectRef.current(id);
            return;
          }
          obj = obj.parent;
        }
        const floorHit = hit.object.userData?.floor === true;
        if (floorHit) {
          onSelectRef.current(null);
          return;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => updateSize());
    resizeObserver.observe(mount);

    const clock = new THREE.Clock();
    let raf = 0;
    const animate = (): void => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      controls.update();
      for (const [id, d] of desksRef.current) {
        const status = statusRef.current[id]?.status ?? 'idle';
        const char = (d as DeskRefs & { char?: THREE.Group }).char;
        if (char) {
          const active = status === 'working' || status === 'thinking';
          char.position.y = active ? Math.abs(Math.sin(t * 5 + d.phase)) * 0.07 : 0;
          char.rotation.z = active ? Math.sin(t * 4 + d.phase) * 0.04 : 0;
        }
        if (status === 'thinking') d.ring.rotation.z = t * 1.8;
        else if (status === 'waiting') d.ring.scale.setScalar((id === selectedRef.current ? 1.35 : 1) * (1 + Math.sin(t * 5) * 0.12));
        else if (id !== selectedRef.current) d.ring.scale.setScalar(1);
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      for (const d of desks.values()) {
        d.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
            obj.geometry?.dispose?.();
            const mat = obj.material as THREE.Material | THREE.Material[] | undefined;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat?.dispose?.();
          }
        });
      }
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild desks when the roster changes.
  useEffect(() => {
    rebuildRef.current?.();
  }, [agents]);

  // Update ring/monitor colors when statuses or selection change.
  useEffect(() => {
    for (const [id, d] of desksRef.current) {
      const status = statuses[id]?.status ?? 'idle';
      const color = STATUS_COLORS[status] ?? 0x5b667a;
      d.ringMat.color.setHex(color);
      d.ringMat.emissive.setHex(color);
      d.ringMat.emissiveIntensity = status === 'idle' ? 0.6 : 1.5;
      d.monitorMat.emissiveIntensity = status === 'idle' ? 0.2 : status === 'working' ? 1.3 : status === 'thinking' ? 0.9 : 0.5;
      if (id !== selectedId) d.ring.scale.setScalar(1);
    }
  }, [statuses, selectedId]);

  return <div className="scene" ref={mountRef} />;
}
