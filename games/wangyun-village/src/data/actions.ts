/** 各人平時站姿與走法。 */
export interface Style { idle: string; walk: string; run: string; talk: string; armed?: string; held?: string; stiff?: number }
export const DEF: Style = { idle: 'idle-a', walk: 'walk-relaxed', run: 'jog', talk: 'idle-talking', armed: 'idle-sword' };
export const STYLES: Record<string, Partial<Style>> = {
  hero: { idle: 'idle-subtle', walk: 'walk-relaxed', run: 'jog' }, girl: { walk: 'walk-female', run: 'run-female' }, innkeeper: { idle: 'idle-foldarms' }, fubo: { idle: 'idle-foldarms', walk: 'walk-formal' }, doctor: { walk: 'walk-formal' }, scholar: { walk: 'walk-formal' }, wang: { walk: 'walk-female' }, water: { walk: 'walk-female' }, shiliu: { walk: 'walk-female', run: 'run-female' }, douzi: { idle: 'idle-a' }, chess: { walk: 'walk-formal' }, gu: { idle: 'idle-foldarms' }, lu: { idle: 'idle-sword', walk: 'walk-formal', run: 'jog' }, wraith: { idle: 'idle-hurt', walk: 'zombie-walk-2', run: 'zombie-walk-2', armed: 'idle-hurt' }, shigan: { armed: 'idle-sword' }, zaopo: { walk: 'walk-female' }, blade: {}, archer: { armed: 'idle-a' },
};
/** 生活動作：片段、手上拿什麼、是否坐著。 */
export const ACTS: Record<string, { c: string; held?: string; hand?: 'l' | 'r' | 'two'; seat?: boolean; rate?: number; drawn?: boolean }> = {
  idle: { c: '' }, stand: { c: 'idle-a', drawn: true }, talk: { c: 'idle-talking' }, sit: { c: 'sitting-idle', seat: true }, rest: { c: 'sit-ground-idle' }, calm: { c: 'idle-subtle' }, study: { c: 'idle-a' }, read: { c: 'sitting-writing', seat: true }, wash: { c: 'fixing-kneeling' }, sell: { c: 'idle-a' }, tongs: { c: 'idle-a' }, chess: { c: 'sitting-idle', seat: true }, sweep: { c: 'idle-a' }, loom: { c: 'sitting-idle', seat: true }, sort: { c: 'idle-a' }, wipe: { c: 'idle-a' }, pound: { c: 'idle-a' }, bellows: { c: 'idle-a' }, haul: { c: 'idle-a' }, pick: { c: 'idle-a' }, hammer: { c: 'hammering', held: 'hammer', hand: 'r' }, guard: { c: 'idle-sword' }, kneel: { c: 'pray' }, bow: { c: 'kneel' }, crouch: { c: 'fixing-kneeling' }, carve: { c: 'sitting-idle', held: 'chisel', hand: 'r', seat: true }, stir: { c: 'idle-a' }, plant: { c: 'idle-a' }, carry: { c: 'walk-carry' }, lantern: { c: 'idle-lantern' },
};
/** 資料裡的「幹活」依地點分成不同的手上動作。 */
const CHORE: Record<string, string> = { mortar: 'pound', forge: 'bellows', forge_side: 'bellows', well_side: 'haul', hearth_side: 'stir', rope_side: 'haul', tea2: 'pick', tea3: 'plant', wash: 'wash', stove: 'stir', loom: 'loom' };
export const actAt = (act: string, place: string): string => (act === 'work' ? CHORE[place.split(/\.|__/).pop()!] ?? 'sort' : act);
