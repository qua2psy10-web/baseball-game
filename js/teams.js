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

// チーム統計の合計
function getTeamStrength(team) {
    if (!team) return 50;
    const stats = team.stats;
    return {
        batting: (stats.batting.contact + stats.batting.power + stats.batting.discipline) / 3,
        pitching: (stats.pitching.velocity + stats.pitching.movement + stats.pitching.control) / 3,
        fielding: (stats.fielding.range + stats.fielding.arm + stats.fielding.error) / 3,
        defense: (stats.defense.insight + stats.defense.confluence + stats.defense.rightSeat) / 3,
        overall: (stats.batting.contact + stats.batting.power + stats.pitching.velocity + stats.pitching.control + stats.fielding.range + stats.defense.insight) / 6
    };
}

// 難易度に応じたAIレベル
function getDifficultyMultiplier() {
    const difficulty = document.getElementById('setting-difficulty')?.value || 'normal';
    const multipliers = {
        easy: 0.7,
        normal: 1.0,
        hard: 1.3,
        allstar: 1.5
    };
    return multipliers[difficulty] || 1.0;
}