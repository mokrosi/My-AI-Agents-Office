import type { Agent, AgentRunStatus, Department, DepartmentId } from '../../shared/types.ts';
import { DEPARTMENTS, departmentColor } from '../departments.ts';

/** The single-room HQ. Floor spans x ∈ [-halfW, halfW], z ∈ [-halfD, halfD]; walls sit at -x and -z. */
export const ROOM = { halfW: 16, halfD: 10, wallH: 5.6 };

export interface PodZone {
  id: DepartmentId;
  cx: number;
  cz: number;
  /** Rug width (x) and depth (z). */
  w: number;
  d: number;
  /** Desk rows from the back wall toward the camera. Each row lists desk centre x positions. */
  rows: { z: number; xs: number[] }[];
}

/**
 * Five pod zones inside one open-plan room. The lead is always seated first (back-left row),
 * which leaves the centre free for the boardroom and leaves the left wall for the server room and reception.
 */
export const POD_ZONES: PodZone[] = [
  {
    id: 'engineering',
    cx: -9.6,
    cz: -3.9,
    w: 8.6,
    d: 6.4,
    rows: [
      { z: -5.6, xs: [-12.2, -9.6, -7.0] },
      { z: -2.8, xs: [-10.9, -8.3] },
    ],
  },
  {
    id: 'quality',
    cx: 4.0,
    cz: -3.9,
    w: 8.2,
    d: 6.4,
    rows: [
      { z: -5.6, xs: [1.4, 4.0, 6.6] },
      { z: -2.8, xs: [2.7, 5.3] },
    ],
  },
  {
    id: 'review',
    cx: 11.7,
    cz: -3.9,
    w: 5.0,
    d: 6.4,
    rows: [
      { z: -5.6, xs: [10.4, 13.0] },
      { z: -2.8, xs: [10.4, 13.0] },
    ],
  },
  {
    id: 'devops',
    cx: -10.1,
    cz: 3.8,
    w: 5.0,
    d: 6.2,
    rows: [
      { z: 2.4, xs: [-11.4, -8.8] },
      { z: 5.2, xs: [-11.4, -8.8] },
    ],
  },
  {
    id: 'maintenance',
    cx: 10.7,
    cz: 3.8,
    w: 5.0,
    d: 6.2,
    rows: [
      { z: 2.4, xs: [9.4, 12.0] },
      { z: 5.2, xs: [9.4, 12.0] },
    ],
  },
];

export interface SeatLayout {
  agent: Agent;
  dept: Department;
  zone: PodZone;
  index: number;
  /** Position within the pod, used to stagger name tags so neighbours never collide. */
  localIndex: number;
  x: number;
  z: number;
  /** Clawd stands on the camera side of the desk so the face stays visible. */
  clawdZ: number;
  phase: number;
}

export function computeLayout(agents: Agent[]): SeatLayout[] {
  const seats: SeatLayout[] = [];
  let runningIndex = 0;
  for (const zone of POD_ZONES) {
    const dept = DEPARTMENTS.find((d) => d.id === zone.id);
    if (!dept) continue;
    const members = agents.filter((a) => a.department === zone.id);
    const ordered = [...members.filter((a) => a.lead), ...members.filter((a) => !a.lead)];
    const slots: { x: number; z: number }[] = [];
    for (const row of zone.rows) {
      for (const x of row.xs) slots.push({ x, z: row.z });
    }
    ordered.forEach((agent, i) => {
      const slot = slots[i];
      if (!slot) return;
      const index = runningIndex++;
      seats.push({
        agent,
        dept,
        zone,
        index,
        localIndex: i,
        x: slot.x,
        z: slot.z,
        clawdZ: slot.z + 0.92,
        phase: (index * 1.618) % 6.283,
      });
    });
  }
  return seats;
}

export function podColor(id: DepartmentId): string {
  return departmentColor(id);
}

/** Status colours used by rings, screens and Clawd poses. */
export const STATUS_COLORS: Record<AgentRunStatus, number> = {
  idle: 0x7b8599,
  thinking: 0x7aa2ff,
  working: 0x3ecf8e,
  waiting: 0xf0b04a,
  error: 0xf26b6b,
};

/** Monitor tint multiplied over the shared code texture. */
export const STATUS_SCREEN: Record<AgentRunStatus, number> = {
  idle: 0x7d8aa6,
  thinking: 0x9db8ff,
  working: 0x93ecc2,
  waiting: 0xffd08a,
  error: 0xff9c9c,
};

export const STATUS_CSS: Record<AgentRunStatus, string> = {
  idle: '#7b8599',
  thinking: '#7aa2ff',
  working: '#3ecf8e',
  waiting: '#f0b04a',
  error: '#f26b6b',
};
