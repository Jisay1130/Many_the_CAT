// 진행 상황 저장과 능력 강화. 탐험이 끝날 때마다 브라우저에 저장한다.
export type UpgradeId = 'paws' | 'suit' | 'claws' | 'voice';
export type Upgrades = Record<UpgradeId, number>;

export const MAX_LEVEL = 3;
export const CHAPTERS = 8;
/** 여섯 장이던 때의 기록을 지금의 번호로 옮긴다. 2장과 6장이 새로 끼어들었다 */
const FROM_SIX = [0, 1, 3, 4, 5, 7, 8], ADDED = [1, 5];
/** 이야기의 장을 처음 끝냈을 때 받는 캣닢 */
export const CHAPTER_NIP = 3;
export const COSTS = [3, 5, 8];
export const UPGRADES: { id: UpgradeId; name: string; effect: (level: number) => string }[] = [
  { id: 'paws', name: '말랑 발바닥', effect: (n) => `우다다 진동 ${n * 14}% 감소` },
  { id: 'suit', name: '그루밍 슈트', effect: (n) => `물 소모 ${n * 13}% 감소` },
  { id: 'claws', name: '냥펀치', effect: (n) => `캣닢 캐는 시간 ${n * 17}% 단축` },
  { id: 'voice', name: '우렁찬 야옹', effect: (n) => `유인 거리 ${26 + n * 5}m, 다시 울기까지 ${12 - n * 2}초` },
];

export interface Save {
  v: 1;
  /** 가방에 모아 둔 캣닢 */
  nip: number;
  up: Upgrades;
  /** 다음에 떠날 탐험 번호 (1부터). 성공하면 하나 오른다 */
  stage: number;
  runs: number;
  /** 가장 빠른 성공 기록(초). 없으면 0 */
  best: number;
  /** 끝까지 본 이야기 장 수 (0~8). 다음 장까지 열린다 */
  story: number;
  /** 이미 지나온 자리에 새로 생겨 아직 못 본 장 */
  fresh: number[];
}

export const newSave = (): Save => ({ v: 1, nip: 0, up: { paws: 0, suit: 0, claws: 0, voice: 0 }, stage: 1, runs: 0, best: 0, story: 0, fresh: [] });

const int = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min;

/** 손상되었거나 모르는 형식이면 새로 시작한다. */
export function parseSave(text: string | null): Save {
  const s = newSave();
  if (!text) return s;
  try {
    const d = JSON.parse(text);
    if (d?.v !== 1) return s;
    s.nip = int(d.nip, 0, 9999); s.stage = int(d.stage, 1, 999); s.runs = int(d.runs, 0, 99999); s.best = int(d.best, 0, 99999);
    // fresh가 없으면 여섯 장이던 때의 기록이다
    if (Array.isArray(d.fresh)) { s.story = int(d.story, 0, CHAPTERS); s.fresh = ADDED.filter((k) => k < s.story && d.fresh.includes(k)); } else { s.story = FROM_SIX[int(d.story, 0, 6)]; s.fresh = ADDED.filter((k) => k < s.story); }
    for (const u of UPGRADES) s.up[u.id] = int(d.up?.[u.id], 0, MAX_LEVEL);
  } catch { /* 새 저장으로 시작 */ }
  return s;
}

export const nextCost = (s: Save, id: UpgradeId) => (s.up[id] < MAX_LEVEL ? COSTS[s.up[id]] : null);

export function buy(s: Save, id: UpgradeId): boolean {
  const c = nextCost(s, id);
  if (c === null || s.nip < c) return false;
  s.nip -= c; s.up[id]++;
  return true;
}

/** 탐험 결과를 반영하고 가방에 넣은 캣닢 수를 돌려준다. 실패하면 절반만 건진다. */
export function settle(s: Save, won: boolean, catnip: number, time: number): number {
  const kept = won ? catnip : Math.floor(catnip / 2);
  s.nip += kept; s.runs++;
  if (won) { s.stage++; s.best = s.best ? Math.min(s.best, Math.ceil(time)) : Math.ceil(time); }
  return kept;
}

/** 장을 끝낸 것을 기록하고, 처음이면 캣닢을 준다. */
export function finishChapter(s: Save, index: number): number {
  const late = s.fresh.includes(index); if (index < s.story && !late) return 0;
  s.fresh = s.fresh.filter((k) => k !== index); s.story = Math.max(s.story, Math.min(CHAPTERS, index + 1)); s.nip += CHAPTER_NIP;
  return CHAPTER_NIP;
}

const KEY = 'manys-dune-save';
export function load(): Save { try { return parseSave(localStorage.getItem(KEY)); } catch { return newSave(); } }
/** 저장 공간을 쓸 수 없는 환경이면 false */
export function store(s: Save): boolean { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
