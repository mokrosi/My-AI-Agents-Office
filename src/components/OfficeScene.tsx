import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Crown, Minus, Plus, RotateCcw } from 'lucide-react';
import type { Agent, AgentRunStatus, AgentStatus, DepartmentId } from '../../shared/types.ts';
import { DEPARTMENTS, departmentColor, departmentLabel } from '../departments.ts';
import { agentDisplayName, statusLabel } from '../format.ts';
import { PROVIDERS } from '../../shared/providers.ts';
import { createProviderCharacter, type ProviderCharacterRig } from './characters.ts';
import { computeLayout, POD_ZONES, ROOM, STATUS_COLORS, STATUS_SCREEN, type PodZone, type SeatLayout } from '../office/layout.ts';
import { makeCodeTexture } from '../office/textures.ts';
import { buildRoom } from '../office/buildRoom.ts';

interface Props {
  agents: Agent[];
  statuses: Record<string, AgentStatus>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

const TARGET = new THREE.Vector3(0.1, 1.5, 0.1);
const VIEW_DIR = new THREE.Vector3(1, 1.12, 1.28).normalize();
const INITIAL_ZOOM = 1;

interface SeatRuntime {
  seat: SeatLayout;
  rig: ProviderCharacterRig;
  screenMat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  selectRing: THREE.Mesh;
  hoverRing: THREE.Mesh;
  label: HTMLButtonElement | null;
}

function roundedBoxGeo(w: number, h: number, d: number, r: number): RoundedBoxGeometry {
  return new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.48));
}

export default function OfficeScene({ agents, statuses, selectedId, onSelect }: Props) {
  const seats = useMemo(() => computeLayout(agents), [agents]);
  const agentKey = useMemo(
    () => seats.map((s) => `${s.agent.id}:${s.agent.department}:${s.agent.lead ? 1 : 0}:${s.agent.provider ?? 'claude'}:${s.agent.model ?? ''}`).join('|'),
    [seats],
  );

  const mountRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const podRefs = useRef<Map<DepartmentId, HTMLButtonElement>>(new Map());
  const statusesRef = useRef(statuses);
  const selectedRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const hoveredRef = useRef<string | null>(null);
  const apiRef = useRef<{ reset: () => void; zoom: (factor: number) => void } | null>(null);

  useEffect(() => {
    statusesRef.current = statuses;
    selectedRef.current = selectedId;
    onSelectRef.current = onSelect;
  }, [statuses, selectedId, onSelect]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    const onMotionChange = (): void => {
      reducedMotion = motionQuery.matches;
    };
    motionQuery.addEventListener('change', onMotionChange);

    // ---------- Renderer, scene, environment ----------
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envTarget = pmrem.fromScene(envScene, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.22;
    pmrem.dispose();
    envScene.dispose?.();

    const roomUpdate = buildRoom(scene);

    // ---------- Camera & controls ----------
    const camera = new THREE.OrthographicCamera(-14, 14, 9, -9, 0.1, 240);
    camera.position.copy(TARGET).addScaledVector(VIEW_DIR, 70);
    camera.lookAt(TARGET);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(TARGET);
    controls.enableDamping = true;
    controls.dampingFactor = 0.085;
    controls.enablePan = false;
    controls.rotateSpeed = 0.62;
    controls.zoomSpeed = 0.85;
    controls.minZoom = 0.72;
    controls.maxZoom = 2.8;
    controls.minPolarAngle = 0.52;
    controls.maxPolarAngle = 1.3;

    const fitBounds = (): void => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;
      const aspect = w / h;
      camera.updateMatrixWorld(true);
      const inv = camera.matrixWorld.clone().invert();
      const hw = ROOM.halfW + 1.3;
      const hd = ROOM.halfD + 0.9;
      const top = ROOM.wallH + 0.65;
      const pts: [number, number, number][] = [];
      for (const x of [-hw, hw]) for (const y of [-0.95, top]) for (const z of [-hd, hd]) pts.push([x, y, z]);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      const v = new THREE.Vector3();
      for (const [x, y, z] of pts) {
        v.set(x, y, z).sub(TARGET).applyMatrix4(inv);
        minX = Math.min(minX, v.x);
        maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y);
        maxY = Math.max(maxY, v.y);
      }
      const halfW = (maxX - minX) / 2;
      const halfH = (maxY - minY) / 2;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const pad = 1.04;
      const needH = Math.max(halfH, halfW / aspect) * pad;
      const needW = needH * aspect;
      camera.left = cx - needW;
      camera.right = cx + needW;
      camera.top = cy + needH;
      camera.bottom = cy - needH;
      camera.updateProjectionMatrix();
    };

    const resize = (): void => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      fitBounds();
    };

    fitBounds();
    resize();

    const resetView = (): void => {
      camera.position.copy(TARGET).addScaledVector(VIEW_DIR, 70);
      camera.up.set(0, 1, 0);
      camera.zoom = INITIAL_ZOOM;
      controls.target.copy(TARGET);
      camera.lookAt(TARGET);
      controls.update();
      fitBounds();
      renderer.render(scene, camera);
    };

    const zoomBy = (factor: number): void => {
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    apiRef.current = { reset: resetView, zoom: zoomBy };

    // ---------- Seats, desks, provider characters ----------
    const codeTex = makeCodeTexture();
    const seatMats = {
      desk: new THREE.MeshStandardMaterial({ color: 0xcb9863, roughness: 0.66 }),
      deskDark: new THREE.MeshStandardMaterial({ color: 0x93663f, roughness: 0.74 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1d212c, roughness: 0.5, metalness: 0.35 }),
      black: new THREE.MeshStandardMaterial({ color: 0x15171f, roughness: 0.6, metalness: 0.15 }),
      cream: new THREE.MeshStandardMaterial({ color: 0xf0e7d8, roughness: 0.7 }),
      clay: new THREE.MeshStandardMaterial({ color: 0xd97757, roughness: 0.65 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.65 }),
      leaf: new THREE.MeshStandardMaterial({ color: 0x5c9a56, roughness: 0.86 }),
      pot: new THREE.MeshStandardMaterial({ color: 0xa9664b, roughness: 0.8 }),
    };
    const mugMats = [seatMats.cream, seatMats.clay, seatMats.brass];
    const pickRoots: THREE.Group[] = [];
    const runtimes: SeatRuntime[] = [];
    const ringGeo = new THREE.RingGeometry(0.94, 1.05, 48);
    const selectGeo = new THREE.RingGeometry(1.15, 1.22, 56);
    const hoverGeo = new THREE.RingGeometry(1.07, 1.13, 56);
    const mugGeo = new THREE.CylinderGeometry(0.062, 0.054, 0.11, 14);

    for (const seat of seats) {
      const root = new THREE.Group();
      root.name = `seat-${seat.agent.id}`;
      root.position.set(seat.x, 0, seat.z);
      root.userData.agentId = seat.agent.id;

      const deskTop = new THREE.Mesh(roundedBoxGeo(2.2, 0.11, 1.14, 0.045), seatMats.desk);
      deskTop.position.set(0, 0.8, 0);
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      root.add(deskTop);

      for (const lx of [-0.97, 0.97]) {
        for (const lz of [-0.45, 0.45]) {
          const leg = new THREE.Mesh(roundedBoxGeo(0.09, 0.78, 0.09, 0.025), seatMats.dark);
          leg.position.set(lx, 0.39, lz);
          leg.castShadow = true;
          root.add(leg);
        }
      }
      const drawer = new THREE.Mesh(roundedBoxGeo(0.56, 0.42, 0.96, 0.04), seatMats.deskDark);
      drawer.position.set(0.76, 0.56, 0);
      drawer.castShadow = true;
      drawer.receiveShadow = true;
      root.add(drawer);
      const handle = new THREE.Mesh(roundedBoxGeo(0.28, 0.035, 0.04, 0.012), seatMats.brass);
      handle.position.set(0.76, 0.64, 0.5);
      root.add(handle);

      // Monitor (faces +z, toward the camera and the Clawd standing in front of it)
      const base = new THREE.Mesh(roundedBoxGeo(0.42, 0.035, 0.24, 0.015), seatMats.black);
      base.position.set(0, 0.872, -0.16);
      root.add(base);
      const neck = new THREE.Mesh(roundedBoxGeo(0.09, 0.3, 0.06, 0.02), seatMats.dark);
      neck.position.set(0, 1.0, -0.2);
      neck.castShadow = true;
      root.add(neck);
      const monitor = new THREE.Mesh(roundedBoxGeo(1.1, 0.64, 0.075, 0.035), seatMats.black);
      monitor.position.set(0, 1.3, -0.2);
      monitor.castShadow = true;
      root.add(monitor);
      const screenMat = new THREE.MeshBasicMaterial({ map: codeTex, color: STATUS_SCREEN.idle, toneMapped: false });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.52), screenMat);
      screen.position.set(0, 1.3, -0.155);
      root.add(screen);

      const keyboard = new THREE.Mesh(roundedBoxGeo(0.72, 0.035, 0.22, 0.015), seatMats.dark);
      keyboard.position.set(0, 0.873, 0.27);
      root.add(keyboard);
      const mouse = new THREE.Mesh(roundedBoxGeo(0.12, 0.035, 0.17, 0.02), seatMats.black);
      mouse.position.set(0.5, 0.873, 0.27);
      root.add(mouse);
      const mug = new THREE.Mesh(mugGeo, mugMats[seat.index % mugMats.length] ?? seatMats.clay);
      mug.position.set(-0.74, 0.915, 0.26);
      mug.castShadow = true;
      root.add(mug);
      const notebook = new THREE.Mesh(roundedBoxGeo(0.3, 0.025, 0.22, 0.012), seatMats.cream);
      notebook.position.set(-0.46, 0.868, 0.02);
      notebook.rotation.y = 0.18;
      root.add(notebook);

      // A tiny desk succulent on every third desk
      if (seat.index % 3 === 0) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.1, 12), seatMats.pot);
        pot.position.set(-0.88, 0.905, -0.3);
        pot.castShadow = true;
        root.add(pot);
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 1), seatMats.leaf);
        leaf.position.set(-0.88, 1.0, -0.3);
        leaf.castShadow = true;
        root.add(leaf);
      }

      // Provider character stands in front of the desk, turned slightly toward the camera
      const rig = createProviderCharacter(seat.agent.provider, { color: departmentColor(seat.agent.department), lead: seat.agent.lead });
      rig.group.position.set(0, 0.035, 0.98);
      rig.group.scale.setScalar(1.45);
      rig.group.rotation.y = 0.2;
      root.add(rig.group);

      // Floor rings: status, hover, selection
      const ringMat = new THREE.MeshBasicMaterial({
        color: STATUS_COLORS.idle,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.075, 0.98);
      root.add(ring);

      const hoverRing = new THREE.Mesh(
        hoverGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
      );
      hoverRing.rotation.x = -Math.PI / 2;
      hoverRing.position.set(0, 0.079, 0.98);
      hoverRing.visible = false;
      root.add(hoverRing);

      const selectRing = new THREE.Mesh(
        selectGeo,
        new THREE.MeshBasicMaterial({ color: 0xf0a177, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
      );
      selectRing.rotation.x = -Math.PI / 2;
      selectRing.position.set(0, 0.083, 0.98);
      selectRing.visible = false;
      root.add(selectRing);

      scene.add(root);
      pickRoots.push(root);
      runtimes.push({
        seat,
        rig,
        screenMat,
        ring,
        ringMat,
        selectRing,
        hoverRing,
        label: labelsRef.current.get(seat.agent.id) ?? null,
      });
    }

    // ---------- Picking ----------
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const canvas = renderer.domElement;

    const setPointer = (ev: PointerEvent): void => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const pickAgent = (): string | null => {
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickRoots, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          const id = obj.userData.agentId as string | undefined;
          if (id) return id;
          obj = obj.parent;
        }
      }
      return null;
    };

    let downX = 0;
    let downY = 0;
    let downAt = 0;

    const onPointerDown = (ev: PointerEvent): void => {
      downX = ev.clientX;
      downY = ev.clientY;
      downAt = performance.now();
    };

    const onPointerUp = (ev: PointerEvent): void => {
      if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6 || performance.now() - downAt > 700) return;
      setPointer(ev);
      onSelectRef.current(pickAgent());
    };

    const onPointerMove = (ev: PointerEvent): void => {
      if (ev.buttons !== 0) {
        canvas.style.cursor = 'grabbing';
        return;
      }
      setPointer(ev);
      const id = pickAgent();
      hoveredRef.current = id;
      canvas.style.cursor = id ? 'pointer' : 'grab';
    };

    const onPointerLeave = (): void => {
      hoveredRef.current = null;
      canvas.style.cursor = 'grab';
    };

    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(mount);

    // ---------- Animation loop ----------
    const clock = new THREE.Clock();
    let frame = 0;
    let disposed = false;
    const schedule = (): void => {
      if (disposed || document.hidden || frame) return;
      frame = requestAnimationFrame(tick);
    };
    const anchor = new THREE.Vector3();
    const projected = new THREE.Vector3();
    const sizeCache = new Map<Element, { w: number; h: number }>();
    interface Rect {
      left: number;
      right: number;
      top: number;
      bottom: number;
    }
    const measure = (el: HTMLElement): { w: number; h: number } => {
      let s = sizeCache.get(el);
      if (!s || s.w === 0) {
        s = { w: el.offsetWidth || 64, h: el.offsetHeight || 18 };
        sizeCache.set(el, s);
      }
      return s;
    };

    /**
     * Pod tags always stay pinned just behind the back-left edge of their rug. Seat name tags are
     * revealed one at a time on hover, keyboard focus or selection so the room stays uncluttered.
     */
    const updateLabels = (selectedId: string | null, hoveredId: string | null): void => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;

      const podRects: Rect[] = [];
      for (const zone of POD_ZONES) {
        const el = podRefs.current.get(zone.id);
        if (!el) continue;
        anchor.set(zone.cx - zone.w / 2 + 0.75, 0.4, zone.cz - zone.d / 2 - 0.42);
        projected.copy(anchor).project(camera);
        const x = (projected.x * 0.5 + 0.5) * w;
        const y = (-projected.y * 0.5 + 0.5) * h;
        const { w: pw, h: ph } = measure(el);
        podRects.push({ left: x - pw / 2 - 4, right: x + pw / 2 + 4, top: y - ph / 2 - 4, bottom: y + ph / 2 + 4 });
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }

      const active = document.activeElement;
      const selected = runtimes.find((rt) => rt.seat.agent.id === selectedId);
      const shown = runtimes
        .map((rt) => {
          const id = rt.seat.agent.id;
          const el = rt.label ?? labelsRef.current.get(id) ?? null;
          rt.label = el;
          if (!el) return null;
          const show =
            id === selectedId ||
            id === hoveredId ||
            el === active ||
            (rt === selected && selectedId !== null && !hoveredId);
          el.dataset.show = show ? 'true' : 'false';
          return show ? { rt, el } : null;
        })
        .filter((p): p is { rt: SeatRuntime; el: HTMLButtonElement } => p !== null)
        // Hovered/focused first, selected last so the selected tag wins the top-most spot.
        .sort((a, b) => Number(a.rt.seat.agent.id === selectedId) - Number(b.rt.seat.agent.id === selectedId));

      const placed = [...podRects];
      for (const { rt, el } of shown) {
        anchor.set(rt.seat.x, 2.0, rt.seat.clawdZ);
        projected.copy(anchor).project(camera);
        const x = (projected.x * 0.5 + 0.5) * w;
        let bottom = (-projected.y * 0.5 + 0.5) * h - 5;
        const { w: lw, h: lh } = measure(el);
        const left = x - lw / 2 - 3;
        const right = x + lw / 2 + 3;
        for (let pass = 0; pass < 8; pass++) {
          let blockedTop: number | null = null;
          const top = bottom - lh - 3;
          for (const r of placed) {
            if (right <= r.left || left >= r.right) continue;
            if (top < r.bottom && bottom > r.top) blockedTop = blockedTop === null ? r.top : Math.min(blockedTop, r.top);
          }
          if (blockedTop === null) break;
          bottom = blockedTop - 3;
        }
        placed.push({ left, right, top: bottom - lh - 3, bottom });
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${bottom.toFixed(1)}px, 0) translate(-50%, -100%)`;
      }
    };

    const tick = (): void => {
      frame = 0;
      if (disposed || document.hidden) return;
      schedule();
      const delta = Math.min(clock.getDelta(), 0.05);
      const time = clock.elapsedTime;
      void delta;
      controls.update();
      roomUpdate(reducedMotion ? 0 : time);

      const selected = selectedRef.current;
      const hovered = hoveredRef.current;
      const animTime = reducedMotion ? 0 : time;

      for (const rt of runtimes) {
        const id = rt.seat.agent.id;
        const status: AgentRunStatus = statusesRef.current[id]?.status ?? 'idle';
        const isSelected = selected === id;
        const isHovered = hovered === id;

        rt.rig.update({ status, time, phase: rt.seat.phase, reducedMotion, selected: isSelected, hovered: isHovered });

        rt.screenMat.color.setHex(STATUS_SCREEN[status]);
        rt.ringMat.color.setHex(STATUS_COLORS[status]);
        const pulse = 0.5 + 0.5 * Math.sin(animTime * 3.4 + rt.seat.phase);
        switch (status) {
          case 'working':
            rt.ring.scale.setScalar(1 + 0.07 * pulse);
            rt.ringMat.opacity = 0.62 + 0.32 * pulse;
            break;
          case 'thinking':
            rt.ring.scale.setScalar(1 + 0.04 * pulse);
            rt.ringMat.opacity = 0.5 + 0.32 * pulse;
            break;
          case 'waiting':
            rt.ring.scale.setScalar(1 + 0.13 * pulse);
            rt.ringMat.opacity = 0.55 + 0.4 * pulse;
            break;
          case 'error':
            rt.ring.scale.setScalar(1);
            rt.ringMat.opacity = 0.35 + 0.55 * Math.abs(Math.sin(animTime * 8 + rt.seat.phase));
            break;
          default:
            rt.ring.scale.setScalar(1);
            rt.ringMat.opacity = 0.34;
        }
        rt.selectRing.visible = isSelected;
        rt.selectRing.rotation.z = animTime * 0.4;
        rt.hoverRing.visible = isHovered && !isSelected;
      }

      updateLabels(selected, hovered);
      renderer.render(scene, camera);
    };

    const onVisibilityChange = (): void => {
      if (document.hidden) {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
      } else {
        clock.start();
        schedule();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    schedule();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      controls.dispose();
      apiRef.current = null;
      for (const rt of runtimes) rt.rig.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mat = obj.material;
          const mats = Array.isArray(mat) ? mat : [mat];
          for (const m of mats) {
            const anyMat = m as THREE.MeshStandardMaterial;
            anyMat.map?.dispose();
            m.dispose();
          }
        }
      });
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentElement === mount) mount.removeChild(canvas);
    };
  }, [agentKey]);

  const onSceneKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape' && selectedId) {
      e.stopPropagation();
      onSelect(null);
    }
  };

  return (
    <>
      <div ref={mountRef} className="stage-canvas" aria-hidden="true" />
      <div className="stage-overlay" onKeyDown={onSceneKeyDown}>
        {POD_ZONES.map((zone: PodZone) => {
          const dept = DEPARTMENTS.find((d) => d.id === zone.id);
          const lead = seats.find((s) => s.dept.id === zone.id && s.agent.lead)?.agent;
          return (
            <button
              key={zone.id}
              type="button"
              className="pod-tag"
              data-lead={lead ? 'true' : 'false'}
              style={{ '--pod-color': dept ? departmentColor(dept.id) : '#8899aa' } as CSSProperties}
              ref={(el) => {
                if (el) podRefs.current.set(zone.id, el);
                else podRefs.current.delete(zone.id);
              }}
              onClick={() => lead && onSelect(lead.id)}
              onFocus={() => {
                if (lead) hoveredRef.current = lead.id;
              }}
              onBlur={() => {
                if (lead && hoveredRef.current === lead.id) hoveredRef.current = null;
              }}
              tabIndex={lead ? 0 : -1}
              aria-label={lead ? `Select ${departmentLabel(zone.id)} pod lead ${agentDisplayName(lead.name)}` : `${departmentLabel(zone.id)} pod`}
            >
              <span className="pod-tag-dot" aria-hidden />
              {departmentLabel(zone.id)}
            </button>
          );
        })}
        {seats.map((seat) => {
          const status = statuses[seat.agent.id]?.status ?? 'idle';
          const name = agentDisplayName(seat.agent.name);
          const providerId = seat.agent.provider ?? 'claude';
          const provider = PROVIDERS[providerId];
          return (
            <button
              key={seat.agent.id}
              type="button"
              className="seat-label"
              data-selected={selectedId === seat.agent.id}
              ref={(el) => {
                if (el) labelsRef.current.set(seat.agent.id, el);
                else labelsRef.current.delete(seat.agent.id);
              }}
              onClick={() => onSelect(seat.agent.id)}
              onFocus={() => {
                hoveredRef.current = seat.agent.id;
              }}
              onBlur={() => {
                if (hoveredRef.current === seat.agent.id) hoveredRef.current = null;
              }}
              aria-label={`${name}, ${seat.agent.role}, ${departmentLabel(seat.agent.department)} pod${seat.agent.lead ? ', pod lead' : ''}, ${provider.label}, ${statusLabel(status)}`}
              title={`${name} (${provider.label} · ${provider.character}) — ${statusLabel(status)}`}
            >
              <span className="status-dot" data-status={status} aria-hidden />
              {seat.agent.lead && <Crown size={10} className="text-[#e8b84a]" aria-hidden />}
              {name}
              <span
                aria-hidden
                title={provider.label}
                style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', marginInlineStart: 2, background: provider.color }}
              />
            </button>
          );
        })}
      </div>
      <div className="stage-toolbar" role="toolbar" aria-label="Scene controls" onKeyDown={onSceneKeyDown}>
        <button type="button" className="stage-tool-btn" onClick={() => apiRef.current?.zoom(1.2)} aria-label="Zoom in" title="Zoom in">
          <Plus size={14} />
        </button>
        <button type="button" className="stage-tool-btn" onClick={() => apiRef.current?.zoom(1 / 1.2)} aria-label="Zoom out" title="Zoom out">
          <Minus size={14} />
        </button>
        <button type="button" className="stage-tool-btn" onClick={() => apiRef.current?.reset()} aria-label="Reset view" title="Reset view">
          <RotateCcw size={13} />
          <span className="hidden sm:inline">Reset view</span>
        </button>
      </div>
      <div className="stage-hint" aria-hidden="true">
        Drag to orbit · scroll to zoom · click a seat
      </div>
    </>
  );
}
