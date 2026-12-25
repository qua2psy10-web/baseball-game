// チームデータ定義
const TEAMS = [
    {
        id: 'dragons',
        name: '東京ドラゴンズ',
        nickname: 'DRG',
        color: '#003087',
        secondaryColor: '#FFFFFF',
        logo: '🐉',
        stats: {
            batting: { contact: 75, power: 80, discipline: 70, eye: 75, avoidance: 70 },
            pitching: { velocity: 80, movement: 75, control: 70, endurance: 75 },
            fielding: { range: 75, arm: 70, error: 70 },
            defense: { insight: 70, confluence: 70, rightSeat: 70 }
        }
    },
    {
        id: 'giants',
        name: '東京ジャイアンツ',
        nickname: 'TJT',
        color: '#fd5a1d',
        secondaryColor: '#000000',
        logo: '⚡',
        stats: {
            batting: { contact: 70, power: 85, discipline: 65, eye: 70, avoidance: 65 },
            pitching: { velocity: 85, movement: 70, control: 75, endurance: 70 },
            fielding: { range: 70, arm: 75, error: 75 },
            defense: { insight: 75, confluence: 70, rightSeat: 75 }
        }
    },
    {
        id: 'swallows',
        name: '神户スワローズ',
        nickname: 'SWA',
        color: '#002d72',
        secondaryColor: '#00a0e9',
        logo: '🐦',
        stats: {
            batting: { contact: 80, power: 65, discipline: 75, eye: 80, avoidance: 75 },
            pitching: { velocity: 75, movement: 80, control: 80, endurance: 75 },
            fielding: { range: 80, arm: 65, error: 70 },
            defense: { insight: 70, confluence: 75, rightSeat: 70 }
        }
    },
    {
        id: 'carp',
        name: '広島カープ',
        nickname: 'CAR',
        color: '#c0197b',
        secondaryColor: '#000000',
        logo: '🐟',
        stats: {
            batting: { contact: 75, power: 70, discipline: 70, eye: 75, avoidance: 70 },
            pitching: { velocity: 75, movement: 75, control: 75, endurance: 75 },
            fielding: { range: 75, arm: 70, error: 70 },
            defense: { insight: 75, confluence: 70, rightSeat: 75 }
        }
    },
    {
        id: 'baystars',
        name: '大阪ベイスターズ',
        nickname: 'BAY',
        color: '#003da5',
        secondaryColor: '#00a0e9',
        logo: '⭐',
        stats: {
            batting: { contact: 72, power: 72, discipline: 72, eye: 72, avoidance: 72 },
            pitching: { velocity: 78, movement: 72, control: 72, endurance: 78 },
            fielding: { range: 72, arm: 72, error: 72 },
            defense: { insight: 72, confluence: 72, rightSeat: 72 }
        }
    },
    {
        id: 'bisons',
        name: '東京バイソンス',
        nickname: 'BIS',
        color: '#003c71',
        secondaryColor: '#00a0e9',
        logo: '🐂',
        stats: {
            batting: { contact: 78, power: 68, discipline: 80, eye: 78, avoidance: 75 },
            pitching: { velocity: 72, movement: 78, control: 82, endurance: 72 },
            fielding: { range: 78, arm: 68, error: 72 },
            defense: { insight: 72, confluence: 78, rightSeat: 72 }
        }
    },
    {
        id: 'eagles',
        name: '福冈イーグルス',
        nickname: 'EAG',
        color: '#002663',
        secondaryColor: '#b17e27',
        logo: '🦅',
        stats: {
            batting: { contact: 72, power: 78, discipline: 70, eye: 72, avoidance: 70 },
            pitching: { velocity: 80, movement: 72, control: 70, endurance: 78 },
            fielding: { range: 75, arm: 72, error: 72 },
            defense: { insight: 72, confluence: 72, rightSeat: 75 }
        }
    },
    {
        id: 'fighters',
        name: '北海道ファイターズ',
        nickname: 'FIG',
        color: '#002d72',
        secondaryColor: '#00a0e9',
        logo: '🦁',
        stats: {
            batting: { contact: 70, power: 82, discipline: 68, eye: 72, avoidance: 68 },
            pitching: { velocity: 82, movement: 70, control: 72, endurance: 75 },
            fielding: { range: 72, arm: 75, error: 70 },
            defense: { insight: 70, confluence: 75, rightSeat: 70 }
        }
    },
    {
        id: 'lions',
        name: '埼玉ライオンズ',
        nickname: 'LIO',
        color: '#003da5',
        secondaryColor: '#00a0e9',
        logo: '🦁',
        stats: {
            batting: { contact: 73, power: 75, discipline: 70, eye: 73, avoidance: 70 },
            pitching: { velocity: 75, movement: 75, control: 78, endurance: 73 },
            fielding: { range: 73, arm: 70, error: 73 },
            defense: { insight: 73, confluence: 73, rightSeat: 73 }
        }
    },
    {
        id: 'hawks',
        name: '東京ハークス',
        nickname: 'HAW',
        color: '#b17e27',
        secondaryColor: '#000000',
        logo: '🦅',
        stats: {
            batting: { contact: 78, power: 65, discipline: 78, eye: 80, avoidance: 72 },
            pitching: { velocity: 72, movement: 78, control: 75, endurance: 72 },
            fielding: { range: 80, arm: 65, error: 70 },
            defense: { insight: 72, confluence: 78, rightSeat: 72 }
        }
    },
    {
        id: 'marins',
        name: 'マリンズ',
        nickname: 'MAR',
        color: '#00a3e0',
        secondaryColor: '#cfb88c',
        logo: '🐟',
        stats: {
            batting: { contact: 75, power: 70, discipline: 72, eye: 75, avoidance: 70 },
            pitching: { velocity: 76, movement: 74, control: 74, endurance: 76 },
            fielding: { range: 76, arm: 72, error: 72 },
            defense: { insight: 72, confluence: 74, rightSeat: 76 }
        }
    },
    {
        id: 'golden',
        name: '静岡ゴールデングッズ',
        nickname: 'GOL',
        color: '#ffba00',
        secondaryColor: '#003da5',
        logo: '⭐',
        stats: {
            batting: { contact: 74, power: 72, discipline: 74, eye: 74, avoidance: 72 },
            pitching: { velocity: 74, movement: 76, control: 76, endurance: 74 },
            fielding: { range: 74, arm: 74, error: 74 },
            defense: { insight: 74, confluence: 74, rightSeat: 74 }
        }
    }
];

// ===== 投手陣 =====
// 各チームに5人の投手がいる。チームの投手力をもとに、タイプごとに得意・不得意をつける
const PITCHER_NAMES = ['佐伯', '高森', '水野', '大河内', '黒田', '森下', '早川', '桐山', '野々村', '藤堂', '白石', '真壁',
    '柏木', '西園', '矢吹', '小野寺', '神崎', '東条', '篠原', '浅倉', '久我', '三雲', '鳴海', '宇佐美'];

const PITCHER_TYPES = [
    { role: '先発', type: 'エース', desc: 'スタミナがあり、4つの球種を投げ分ける',
        d: { velocity: 0, movement: 0, control: 2, endurance: 20 },
        pitches: ['fastball', 'curve', 'slider', 'changeup'], best: 'slider' },
    { role: '中継ぎ', type: '速球派', desc: '球は速いが、コントロールは荒れ気味',
        d: { velocity: 14, movement: -4, control: -12, endurance: -35 },
        pitches: ['fastball', 'slider', 'forkball'], best: 'fastball' },
    { role: '中継ぎ', type: '技巧派', desc: '球速は控えめだが、コントロールが抜群',
        d: { velocity: -12, movement: 6, control: 14, endurance: -20 },
        pitches: ['fastball', 'curve', 'changeup', 'sinker'], best: 'sinker' },
    { role: '中継ぎ', type: '変化球派', desc: 'よく曲がるカーブで空振りを奪う',
        d: { velocity: -4, movement: 14, control: -2, endurance: -30 },
        pitches: ['fastball', 'curve', 'slider', 'forkball'], best: 'curve' },
    { role: '抑え', type: '守護神', desc: '速球とフォークで抑える。スタミナは少ない',
        d: { velocity: 10, movement: 10, control: 4, endurance: -50 },
        pitches: ['fastball', 'forkball', 'slider'], best: 'forkball' }
];

function buildPitchingStaff(team) {
    const idx = Math.max(0, TEAMS.indexOf(team));
    const base = team.stats.pitching;
    const clamp = (v) => Math.max(40, Math.min(99, v));
    return PITCHER_TYPES.map((t, i) => ({
        id: i,
        name: PITCHER_NAMES[(idx * 5 + i) % PITCHER_NAMES.length],
        role: t.role,
        type: t.type,
        desc: t.desc,
        velocity: clamp(base.velocity + t.d.velocity),
        movement: clamp(base.movement + t.d.movement),
        control: clamp(base.control + t.d.control),
        endurance: Math.max(20, base.endurance + t.d.endurance),
        pitches: t.pitches,
        best: t.best
    }));
}

// ===== 控えの野手（代打） =====
// 各チームに4人。チームの打撃力をもとに、タイプごとに得意・不得意をつける
const BENCH_NAMES = ['相沢', '石神', '岩城', '江口', '大森', '片桐', '木島', '倉田', '小松', '酒井', '島田', '杉浦',
    '関根', '田島', '千葉', '土屋', '中野', '新村', '橋爪', '平岡', '福原', '堀内', '松尾', '宮下'];

const BENCH_TYPES = [
    { type: '長距離砲', desc: '当たれば一発。空振りも多い', d: { contact: -8, power: 18, eye: -5 } },
    { type: '巧打者', desc: 'ミートがうまく、タイミングを合わせやすい', d: { contact: 15, power: -10, eye: 5 }, window: 1.12 },
    { type: '勝負強い', desc: '得点圏に走者がいると、ミートも長打力も上がる', d: { contact: 0, power: 0, eye: 0 }, clutch: 12 },
    { type: '代打の切り札', desc: 'ミートも長打力もある、ベンチの切り札', d: { contact: 8, power: 8, eye: 5 }, window: 1.05 }
];

function buildBench(team) {
    const idx = Math.max(0, TEAMS.indexOf(team));
    const base = team.stats.batting;
    const clamp = (v) => Math.max(40, Math.min(99, v));
    return BENCH_TYPES.map((t, i) => ({
        id: i,
        name: BENCH_NAMES[(idx * 4 + i) % BENCH_NAMES.length],
        type: t.type,
        desc: t.desc,
        contact: clamp(base.contact + t.d.contact),
        power: clamp(base.power + t.d.power),
        eye: clamp(base.eye + t.d.eye),
        window: t.window || 1,
        clutch: t.clutch || 0
    }));
}

// ===== 守備固めの選手 =====
// 各チームに2人。試合の終盤に入ると、残りのイニングの守備力が上がる
const DEFENSE_NAMES = ['岡部', '菅原', '谷口', '長尾', '本田', '若林', '植草', '川端', '五十嵐', '辻', '荻野', '吉住',
    '安藤', '笠原', '佐久間', '塚本', '野口', '浜田', '牧', '三浦', '村瀬', '山岸', '湯川', '和田'];

const DEFENSE_TYPES = [
    { pos: 'ショート', type: '内野の名手', desc: 'エラーが少なく、内野の守備範囲が広い', d: { range: 8, arm: 0, error: 15 } },
    { pos: 'センター', type: '外野の名手', desc: '守備範囲が広く、強肩で走者を刺す', d: { range: 12, arm: 15, error: 4 } }
];

function buildDefenseBench(team) {
    const idx = Math.max(0, TEAMS.indexOf(team));
    return DEFENSE_TYPES.map((t, i) => ({
        id: i,
        name: DEFENSE_NAMES[(idx * 2 + i) % DEFENSE_NAMES.length],
        pos: t.pos,
        type: t.type,
        desc: t.desc,
        d: t.d
    }));
}

// ===== 打順（スタメンの9人） =====
// 打順ごとに役割をつける。チームの打撃力をもとに、得意・不得意を足し引きする
const LINEUP_NAMES = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田',
    '佐々木', '山口', '松本', '井上', '木村', '林', '斎藤', '清水', '山崎', '森', '池田', '橋本', '阿部', '石川', '山下',
    '中島', '石井', '小川', '前田', '岡田', '長谷川', '藤田', '後藤', '近藤', '遠藤', '青木', '福田', '太田', '西村', '藤井',
    '金子', '藤原', '中山', '松田', '原田', '竹内', '上田', '武田', '今井', '内田', '菊地', '工藤'];

const LINEUP_SLOTS = [
    { pos: '中', posName: 'センター', type: '俊足', desc: '足が速く、出塁すると相手がいやがる', d: { contact: 6, power: -14, eye: 6, speed: 15 } },
    { pos: '二', posName: 'セカンド', type: '巧打者', desc: 'バットコントロールがうまいつなぎ役', d: { contact: 8, power: -10, eye: 4, speed: 3 } },
    { pos: '右', posName: 'ライト', type: '好打者', desc: 'ミートも長打力もある', d: { contact: 8, power: 6, eye: 4, speed: -5 } },
    { pos: '一', posName: 'ファースト', type: '主砲', desc: 'チームの主砲。一発がある', d: { contact: 2, power: 12, eye: 0, speed: -15 } },
    { pos: '指', posName: 'DH', type: '勝負強い', desc: '得点圏に走者がいると、ミートも長打力も上がる', d: { contact: 0, power: 8, eye: -2, speed: -15 }, clutch: 10 },
    { pos: '三', posName: 'サード', type: '長距離砲', desc: '当たれば一発。空振りも多い', d: { contact: -8, power: 9, eye: -6, speed: -10 } },
    { pos: '左', posName: 'レフト', type: '意外性', desc: '下位打線の伏兵', d: { contact: -2, power: 0, eye: -2, speed: -5 } },
    { pos: '捕', posName: 'キャッチャー', type: '粘り強い', desc: '選球眼がよく、簡単には打ち取られない', d: { contact: -6, power: -8, eye: 4, speed: -20 } },
    { pos: '遊', posName: 'ショート', type: '守備の要', desc: '守備の要。足も速い', d: { contact: -6, power: -12, eye: -2, speed: 10 } }
];

// avoid: 使わない名前（相手チームと名前が重ならないように）
// order: 打順（選手の id を1番から順に並べたもの）。なければ決まった順
function buildLineup(team, avoid = [], order = null) {
    const idx = Math.max(0, TEAMS.indexOf(team));
    const base = team.stats.batting;
    const clamp = (v) => Math.max(40, Math.min(99, v));
    const names = [];
    for (let k = 0; names.length < LINEUP_SLOTS.length && k < LINEUP_NAMES.length; k++) {
        const n = LINEUP_NAMES[(idx * 9 + k) % LINEUP_NAMES.length];
        if (!avoid.includes(n)) names.push(n);
    }
    const players = LINEUP_SLOTS.map((t, i) => ({
        id: i + 1,   // 選手の番号（打順を組み替えても変わらない）
        slot: i + 1, // 打順
        name: names[i],
        pos: t.pos,
        posName: t.posName,
        type: t.type,
        desc: t.desc,
        contact: clamp(base.contact + t.d.contact),
        power: clamp(base.power + t.d.power),
        eye: clamp(base.eye + t.d.eye),
        clutch: t.clutch || 0,
        // 足の速さ（チームの守備範囲をもとにする）。80以上は俊足
        speed: clamp(team.stats.fielding.range + t.d.speed),
        // この試合の成績
        pa: 0, ab: 0, h: 0, hr: 0, rbi: 0
    }));
    if (!isValidOrder(order)) return players;
    return order.map((id, i) => ({ ...players[id - 1], slot: i + 1 }));
}

// 打順が 1〜9 の選手をちょうど1人ずつ並べたものか
function isValidOrder(order) {
    return Array.isArray(order) && order.length === LINEUP_SLOTS.length
        && LINEUP_SLOTS.every((_, i) => order.includes(i + 1));
}
