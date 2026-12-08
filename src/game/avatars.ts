const BG_PALETTES: Array<[string, string]> = [
  ['#38bdf8', '#2563eb'],
  ['#fb7185', '#e11d48'],
  ['#34d399', '#059669'],
  ['#fbbf24', '#d97706'],
  ['#a78bfa', '#7c3aed'],
  ['#f472b6', '#db2777'],
  ['#2dd4bf', '#0d9488'],
  ['#fb923c', '#ea580c'],
];

const SKIN_TONES = ['#f6d5b8', '#eec19a', '#e0a97c', '#c98b5b', '#fbe0c7'];
const HAIR_COLORS = ['#1e293b', '#3b2416', '#5c3a21', '#111827', '#7c2d12', '#4c1d95'];
const SHIRT_COLORS = ['#2563eb', '#e11d48', '#059669', '#d97706', '#7c3aed', '#0284c7', '#db2777'];

export interface NpcProfilePreset {
  username: string;
  avatarUrl: string;
  seed: number;
}

export const NPC_RANDOM_PROFILES: readonly NpcProfilePreset[] = [
  {
    username: 'neko_hoki',
    avatarUrl:
      'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 101,
  },
  {
    username: 'rubah_salju',
    avatarUrl:
      'https://images.unsplash.com/photo-1474511320723-9a56873867b5?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 102,
  },
  {
    username: 'panda_santuy',
    avatarUrl:
      'https://images.unsplash.com/photo-1564349683136-77e08dba1ef7?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 103,
  },
  {
    username: 'puppy_gold',
    avatarUrl:
      'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 104,
  },
  {
    username: 'astro_bumi',
    avatarUrl:
      'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 105,
  },
  {
    username: 'milo_pug',
    avatarUrl:
      'https://images.unsplash.com/photo-1517849845537-4d257902454a?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 106,
  },
  {
    username: 'singa_muda',
    avatarUrl:
      'https://images.unsplash.com/photo-1546182990-dffeafbe841d?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 107,
  },
  {
    username: 'kucing_oren',
    avatarUrl:
      'https://images.unsplash.com/photo-1574158622682-e40e69881006?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 108,
  },
  {
    username: 'beagle_ceria',
    avatarUrl:
      'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 109,
  },
  {
    username: 'tabby_cozy',
    avatarUrl:
      'https://images.unsplash.com/photo-1518791841217-8f162f1e1131?w=160&h=160&fit=crop&auto=format&q=80',
    seed: 110,
  },
  {
    username: 'nadya_putri',
    avatarUrl:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=160&h=160&fit=crop&crop=faces&auto=format&q=80',
    seed: 201,
  },
  {
    username: 'raka_pratama',
    avatarUrl:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=160&h=160&fit=crop&crop=faces&auto=format&q=80',
    seed: 202,
  },
  {
    username: 'dimas_wijaya',
    avatarUrl:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=160&h=160&fit=crop&crop=faces&auto=format&q=80',
    seed: 203,
  },
  {
    username: 'salsa_vibe',
    avatarUrl:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=160&h=160&fit=crop&crop=faces&auto=format&q=80',
    seed: 204,
  },
] as const;

export function pickRandomNpcProfile(
  activeAvatarUrls: ReadonlySet<string>,
  activeUsernames: ReadonlySet<string>,
): NpcProfilePreset {
  const candidates = NPC_RANDOM_PROFILES.filter(
    (p) => !activeAvatarUrls.has(p.avatarUrl) && !activeUsernames.has(p.username),
  );
  const pool = candidates.length > 0 ? candidates : NPC_RANDOM_PROFILES;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return {
    ...chosen,
    seed: chosen.seed + Math.floor(Math.random() * 1000),
  };
}

function hashSeed(seed: number, hint?: string): number {
  let h = Math.abs(seed | 0) + 17;
  if (hint) {
    for (let i = 0; i < hint.length; i++) {
      h = (h * 33 + hint.charCodeAt(i)) | 0;
    }
  }
  return Math.abs(h);
}

export function createDummyAvatarDataUrl(seed: number, hint?: string): string {
  const h = hashSeed(seed, hint);
  const [bgA, bgB] = BG_PALETTES[h % BG_PALETTES.length];
  const skin = SKIN_TONES[(h >> 3) % SKIN_TONES.length];
  const hair = HAIR_COLORS[(h >> 6) % HAIR_COLORS.length];
  const shirt = SHIRT_COLORS[(h >> 9) % SHIRT_COLORS.length];
  const styleVariant = (h >> 12) % 4;
  const hasGlasses = ((h >> 15) % 4) === 0;

  let hairMarkup = '';
  if (styleVariant === 0) {
    hairMarkup = `<path d="M18 30 C18 14 46 14 46 30 C43 21 21 21 18 30 Z" fill="${hair}" />`;
  } else if (styleVariant === 1) {
    hairMarkup = `<path d="M15 34 C15 13 49 13 49 34 L50 52 C42 56 22 56 14 52 Z" fill="${shirt}" />
      <ellipse cx="32" cy="30" rx="12" ry="13" fill="${skin}" />`;
  } else if (styleVariant === 2) {
    hairMarkup = `<path d="M17 26 C18 13 46 13 47 26 Z" fill="${shirt}" />
      <rect x="16" y="23" width="34" height="5" rx="2.5" fill="#0f172a" />`;
  } else {
    hairMarkup = `<circle cx="24" cy="18" r="7" fill="${hair}" />
      <circle cx="32" cy="15" r="8" fill="${hair}" />
      <circle cx="40" cy="18" r="7" fill="${hair}" />`;
  }

  const glassesMarkup = hasGlasses
    ? `<rect x="21" y="26" width="9" height="6" rx="2" fill="none" stroke="#0f172a" stroke-width="1.6"/>
       <rect x="34" y="26" width="9" height="6" rx="2" fill="none" stroke="#0f172a" stroke-width="1.6"/>
       <line x1="30" y1="29" x2="34" y2="29" stroke="#0f172a" stroke-width="1.5"/>`
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgA}"/>
        <stop offset="100%" stop-color="${bgB}"/>
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="32" fill="url(#g)"/>
    <circle cx="32" cy="59" r="21" fill="${shirt}"/>
    <rect x="27" y="38" width="10" height="8" rx="4" fill="${skin}"/>
    <circle cx="32" cy="30" r="13" fill="${skin}"/>
    ${hairMarkup}
    <circle cx="26.5" cy="29.5" r="1.9" fill="#0f172a"/>
    <circle cx="37.5" cy="29.5" r="1.9" fill="#0f172a"/>
    <circle cx="27.2" cy="28.8" r="0.6" fill="#ffffff"/>
    <circle cx="38.2" cy="28.8" r="0.6" fill="#ffffff"/>
    <ellipse cx="23" cy="33" rx="2.3" ry="1.3" fill="#fda4af" opacity="0.7"/>
    <ellipse cx="41" cy="33" rx="2.3" ry="1.3" fill="#fda4af" opacity="0.7"/>
    <path d="M27.5 35.5 Q32 39 36.5 35.5" fill="none" stroke="#7c2d12" stroke-width="1.8" stroke-linecap="round"/>
    ${glassesMarkup}
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function sanitizeAvatarUrl(url?: string): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}
