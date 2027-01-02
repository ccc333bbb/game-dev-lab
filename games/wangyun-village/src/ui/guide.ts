import type { GameData } from '../data/schema.ts';
import type { Device } from '../input.ts';
import { HINT } from '../input.ts';
import { h, icon, key } from './dom.ts';

/** 開場就能讀到。按鍵和遊戲提示用同一張對照表。 */
export function guide(device: Device, selected: number, turn: (page: number) => void, data: GameData) {
  const k = HINT[device];
  const arrival = data.quests.main?.stages.arrive;
  const first = arrival?.at.includes('innkeeper') && data.npcs.innkeeper
    ? '看牌坊旁的告示，再沿箭頭往西找望雲客棧，認下燈債。' + data.npcs.innkeeper.name + '清早在門外掃地，七點後多在櫃台，午間與深夜也看座席。'
    : (arrival?.hint ?? arrival?.text ?? '循牽掛裡的箭頭找人').replace(/。?$/, '。');
  const entries = [
    ['入村', 'scroll', '初入望雲村', [
      ['一　找店', first + '靠近後按「' + k.interact + '」交談。'],
      ['二　問霧', '向三位村民打聽山霧。挑水嫂、老農、棋翁都知道些舊事。牽掛裡的步數會隨著你走近而變小。'],
      ['三　候夜', '客棧二樓歇到入夜，去橋頭見顧長亭。選「請」比試，輸了能選「請前輩指點」。讀過告示和枕下酒帳，也能收劍護燈。'],
      ['四　上山', data.bindings.training.guide],
      ['五　入塚', '沿問鞘山道找到斷劍碑，讀過碑文再往上走，進藏聲劍塚見守劍人。'],
    ]],
    ['操作', 'tassel', '行走江湖', [
      ['走動與視角', k.move + ' 走動，' + k.look + ' 轉向。' + (device === 'keys' ? '按住 Shift 慢走，滾輪調遠近。' : '左搖桿推到底就會跑。')],
      ['交談與察看', '靠近人、門或物件，按「' + k.interact + '」。對話會等你翻頁。'],
      ['出劍', k.light + ' 輕擊，' + k.heavy + ' 重劈，' + k.skill + ' 施放劍意。' + (device === 'keys' ? '按 1 至 4 換招。' : device === 'pad' ? '十字鍵左右換招。' : '學到第二式後點「換」。')],
      ['應敵', k.lock + ' 鎖定，' + k.guard + ' 格擋，' + k.dodge + ' 閃避，' + k.drink + ' 用藥。'],
      ['翻閱', '按「' + k.bag + '」開啟選單。手札記下牽掛，地圖以紅印標出主線去處。'],
    ]],
    ['交手', 'sword_green', '察勢出劍', [
      ['紅圈只能閃', '紅色預警擋不住，往圈外閃。墨色預警能擋也能閃，刀落的瞬間格擋能震開對手。'],
      ['先破架勢', '血條下的細線是架勢。重劈削得快，打空後對手短暫失衡，受傷增加一半。你一直硬擋也會破勢。'],
      ['招式有別', '輕擊可連出四劍。踏霧穿坊往前突進，出招時要對準敵人。劍意用過要歇一歇，也要有足夠真氣。'],
      ['失手之後', '從就近處醒來，或讀取存檔。想輕鬆看故事，可在設定改為「遊山」，劇情不變。'],
    ]],
    ['疑難', 'tea', '行前叮嚀', [
      ['沒聽見聲音', '點按或按鍵開聲，先有風，再有琴。設定裡按「試聽」，磬聲跟音效，琴聲跟配樂。只用手把可能還得點一下。請確認裝置與分頁未靜音。'],
      ['有樂聲卻沒人聲', '打開「人物配音」，確認總音量與音效都不是「無」。人聲隨對話載入，網路中斷仍可讀字幕。'],
      ['存檔去哪了', '自動存檔與三格手動存檔只保存在目前瀏覽器和網址。交手時不能存。無痕視窗關閉或清除網站資料都可能失去進度。'],
      ['畫面不順或暈眩', '降低畫質與視角速度，關閉鏡頭震動也會取消決勝推近。可以調低閃光。'],
    ]],
  ] as const;
  const [, emblem, title, rows] = entries[selected]!;
  const nav = h('div.seg.guide-nav', { 'aria-label': '手冊章節' }, ...entries.map(([name], i) =>
    h('button.nav' + (i === selected ? '.on' : ''), { 'aria-pressed': String(i === selected), onclick: () => turn(i) }, name)));
  return h('div.panel.wide.guide', null, nav,
    h('div.scroll', null, h('h2', null, icon(emblem), title), h('div.ln'),
      ...rows.map(([head, text]) => h('section', null, h('h3', null, head), h('p', null, text))),
      h('p.mut', null, ...(device === 'touch' ? ['點上方換章，滑動翻閱，點「收」回設定'] : [key('← →'), ' 換章　', key('↑ ↓'), ' 翻閱　', key(k.back!), ' 回設定']))));
}
