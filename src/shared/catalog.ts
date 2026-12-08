export type CareerId = 'pengusaha' | 'karyawan' | 'pns';

export interface CareerDef {
  id: CareerId;
  name: string;
  corridorTitle: string;
  tagline: string;
  accentHex: string;
  softBgHex: string;
  textHex: string;
  colorNum: number;
  laneWaypointId: string;
  gateWaypointId: string;
  corridorWaypointId: string;
  exitWaypointId: string;
  surpriseMessages: string[];
}

export const CAREER_CATALOG: Record<CareerId, CareerDef> = {
  pengusaha: {
    id: 'pengusaha',
    name: 'Pengusaha',
    corridorTitle: 'LORONG PENGUSAHA',
    tagline: 'Mandiri, Visioner & Sukses Besar',
    accentHex: '#3856B6',
    softBgHex: '#dbeafe',
    textHex: '#3856B6',
    colorNum: 0x3856b6,
    laneWaypointId: 'lane_pengusaha',
    gateWaypointId: 'gate_pengusaha',
    corridorWaypointId: 'corridor_pengusaha',
    exitWaypointId: 'exit_pengusaha',
    surpriseMessages: [
      'Selamat! Aura Bos Pengusaha Sukses menantimu!',
      'Surprise! Calon CEO & Pengusaha Miliarder!',
      'Mantap! Jalan Pengusaha Mandiri terbuka lebar!',
      'Hoki besar! Bisnis lancar & omzet makin melejit!',
    ],
  },
  karyawan: {
    id: 'karyawan',
    name: 'Karyawan',
    corridorTitle: 'LORONG KARYAWAN',
    tagline: 'Profesional Andal & Karier Melesat',
    accentHex: '#380071',
    softBgHex: '#f3e8ff',
    textHex: '#380071',
    colorNum: 0x380071,
    laneWaypointId: 'lane_karyawan',
    gateWaypointId: 'gate_karyawan',
    corridorWaypointId: 'corridor_karyawan',
    exitWaypointId: 'exit_karyawan',
    surpriseMessages: [
      'Selamat! Karyawan Teladan & Karier Melesat!',
      'Surprise! Promosi jabatan & bonus menantimu!',
      'Keren! Profesional andal dengan rezeki lancar!',
      'Sukses! Tim solid & pencapaian kerja gemilang!',
    ],
  },
  pns: {
    id: 'pns',
    name: 'PNS',
    corridorTitle: 'LORONG PNS',
    tagline: 'Abdi Negara Berprestasi & Mapan',
    accentHex: '#eab308',
    softBgHex: '#fef9c3',
    textHex: '#a16207',
    colorNum: 0xfacc15,
    laneWaypointId: 'lane_pns',
    gateWaypointId: 'gate_pns',
    corridorWaypointId: 'corridor_pns',
    exitWaypointId: 'exit_pns',
    surpriseMessages: [
      'Selamat! Masuk Lorong PNS Berprestasi!',
      'Surprise! Masa depan mapan & penuh berkah!',
      'Gemilang! Pintu PNS terbuka untuk kariermu!',
      'Luar biasa! Karier PNS kebanggaan keluarga!',
    ],
  },
};

export const CAREER_LIST: CareerDef[] = [
  CAREER_CATALOG.pengusaha,
  CAREER_CATALOG.karyawan,
  CAREER_CATALOG.pns,
];

export function pickRandomCareer(): CareerDef {
  return CAREER_LIST[Math.floor(Math.random() * CAREER_LIST.length)];
}

export function pickCareerSurpriseMessage(careerId: CareerId): string {
  const list = CAREER_CATALOG[careerId].surpriseMessages;
  return list[Math.floor(Math.random() * list.length)];
}

export type TikTokConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

export type LiveActivitySource = 'join' | 'chat' | 'like' | 'gift' | 'follow' | 'share';

export type ServerToClientEvent =
  | {
      type: 'tiktok:status';
      status: TikTokConnectionState;
      uniqueId: string;
      roomId?: string;
      message?: string;
    }
  | {
      type: 'tiktok:chat';
      id: string;
      username: string;
      nickname: string;
      avatarUrl?: string;
      comment: string;
      timestamp: number;
    }
  | {
      type: 'tiktok:gift';
      id: string;
      username: string;
      nickname: string;
      avatarUrl?: string;
      giftName: string;
      diamondCount: number;
      repeatCount: number;
      timestamp: number;
    }
  | {
      type: 'tiktok:like';
      username: string;
      nickname: string;
      avatarUrl?: string;
      count: number;
      totalLikes: number;
      timestamp: number;
    }
  | {
      type: 'tiktok:join';
      username: string;
      nickname: string;
      avatarUrl?: string;
      timestamp: number;
    }
  | {
      type: 'tiktok:social';
      username: string;
      nickname: string;
      avatarUrl?: string;
      action: 'follow' | 'share';
      timestamp: number;
    }
  | {
      type: 'tiktok:stats';
      viewerCount: number;
    };

export type ClientToServerEvent =
  | {
      type: 'tiktok:connect';
      uniqueId: string;
    }
  | {
      type: 'tiktok:disconnect';
    };
