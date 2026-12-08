export interface WaypointNode {
  id: string;
  x: number;
  z: number;
  neighbors: string[];
  faceDir?: [number, number];
}

// Elevasi lantai berundak: Aula depan (y=0) -> Ramp mewah (z=1.6..-2.2) -> Teras Lorong Karir diatas (y=1.05)
export function getFloorHeightAt(z: number): number {
  const rampStartZ = 1.6;
  const rampEndZ = -2.2;
  const terraceHeight = 1.05;
  if (z >= rampStartZ) return 0;
  if (z <= rampEndZ) return terraceHeight;
  const t = (rampStartZ - z) / (rampStartZ - rampEndZ);
  return t * terraceHeight;
}

// Koordinat aula mewah: lorong karir di atas & karpet panjang membentang ke depan
export const WAYPOINTS: Record<string, WaypointNode> = {
  entry_left: {
    id: 'entry_left',
    x: -3.2,
    z: 9.2,
    neighbors: ['hall_front'],
  },
  entry_center: {
    id: 'entry_center',
    x: 0.0,
    z: 9.5,
    neighbors: ['hall_front'],
  },
  entry_right: {
    id: 'entry_right',
    x: 3.2,
    z: 9.2,
    neighbors: ['hall_front'],
  },
  hall_front: {
    id: 'hall_front',
    x: 0.0,
    z: 6.8,
    neighbors: ['entry_left', 'entry_center', 'entry_right', 'jump_center', 'jump_left', 'jump_right'],
  },
  jump_center: {
    id: 'jump_center',
    x: 0.0,
    z: 4.5,
    neighbors: ['hall_front', 'jump_left', 'jump_right', 'lane_pengusaha', 'lane_karyawan', 'lane_pns'],
    faceDir: [0, 1],
  },
  jump_left: {
    id: 'jump_left',
    x: -1.55,
    z: 4.7,
    neighbors: ['hall_front', 'jump_center', 'lane_pengusaha', 'lane_karyawan', 'lane_pns'],
    faceDir: [0, 1],
  },
  jump_right: {
    id: 'jump_right',
    x: 1.55,
    z: 4.7,
    neighbors: ['hall_front', 'jump_center', 'lane_pengusaha', 'lane_karyawan', 'lane_pns'],
    faceDir: [0, 1],
  },
  // Awal karpet panjang masing-masing lorong di aula bawah
  lane_pengusaha: {
    id: 'lane_pengusaha',
    x: -2.85,
    z: 2.2,
    neighbors: ['jump_center', 'jump_left', 'jump_right', 'gate_pengusaha'],
    faceDir: [0, -1],
  },
  gate_pengusaha: {
    id: 'gate_pengusaha',
    x: -2.85,
    z: -2.2,
    neighbors: ['lane_pengusaha', 'corridor_pengusaha'],
    faceDir: [0, -1],
  },
  corridor_pengusaha: {
    id: 'corridor_pengusaha',
    x: -2.85,
    z: -3.25,
    neighbors: ['gate_pengusaha', 'exit_pengusaha'],
    faceDir: [0, 1],
  },
  exit_pengusaha: {
    id: 'exit_pengusaha',
    x: -2.85,
    z: -5.8,
    neighbors: ['corridor_pengusaha'],
    faceDir: [0, -1],
  },

  lane_karyawan: {
    id: 'lane_karyawan',
    x: 0.0,
    z: 2.2,
    neighbors: ['jump_center', 'jump_left', 'jump_right', 'gate_karyawan'],
    faceDir: [0, -1],
  },
  gate_karyawan: {
    id: 'gate_karyawan',
    x: 0.0,
    z: -2.2,
    neighbors: ['lane_karyawan', 'corridor_karyawan'],
    faceDir: [0, -1],
  },
  corridor_karyawan: {
    id: 'corridor_karyawan',
    x: 0.0,
    z: -3.25,
    neighbors: ['gate_karyawan', 'exit_karyawan'],
    faceDir: [0, 1],
  },
  exit_karyawan: {
    id: 'exit_karyawan',
    x: 0.0,
    z: -5.8,
    neighbors: ['corridor_karyawan'],
    faceDir: [0, -1],
  },

  lane_pns: {
    id: 'lane_pns',
    x: 2.85,
    z: 2.2,
    neighbors: ['jump_center', 'jump_left', 'jump_right', 'gate_pns'],
    faceDir: [0, -1],
  },
  gate_pns: {
    id: 'gate_pns',
    x: 2.85,
    z: -2.2,
    neighbors: ['lane_pns', 'corridor_pns'],
    faceDir: [0, -1],
  },
  corridor_pns: {
    id: 'corridor_pns',
    x: 2.85,
    z: -3.25,
    neighbors: ['gate_pns', 'exit_pns'],
    faceDir: [0, 1],
  },
  exit_pns: {
    id: 'exit_pns',
    x: 2.85,
    z: -5.8,
    neighbors: ['corridor_pns'],
    faceDir: [0, -1],
  },
};

export const JUMP_SPOTS = ['jump_center', 'jump_left', 'jump_right'] as const;

export const NPC_HALL_SPOTS = ['hall_front', 'jump_left', 'jump_center', 'jump_right'] as const;

export function findNearestWaypointId(x: number, z: number): string {
  let bestId = 'hall_front';
  let bestDist = Infinity;
  for (const node of Object.values(WAYPOINTS)) {
    const dx = node.x - x;
    const dz = node.z - z;
    const dist = dx * dx + dz * dz;
    if (dist < bestDist) {
      bestDist = dist;
      bestId = node.id;
    }
  }
  return bestId;
}

export function findWaypointPath(startId: string, goalId: string): WaypointNode[] {
  if (startId === goalId) {
    return WAYPOINTS[goalId] ? [WAYPOINTS[goalId]] : [];
  }

  const queue: string[][] = [[startId]];
  const visited = new Set<string>([startId]);

  while (queue.length > 0) {
    const path = queue.shift()!;
    const currentId = path[path.length - 1];
    const currentNode = WAYPOINTS[currentId];
    if (!currentNode) continue;

    for (const nextId of currentNode.neighbors) {
      if (visited.has(nextId)) continue;
      const nextPath = [...path, nextId];
      if (nextId === goalId) {
        return nextPath.slice(1).map((id) => WAYPOINTS[id]).filter(Boolean);
      }
      visited.add(nextId);
      queue.push(nextPath);
    }
  }

  return WAYPOINTS[goalId] ? [WAYPOINTS[goalId]] : [];
}
