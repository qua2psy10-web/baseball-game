// ===== シーズン戦（リーグ戦） =====
// あなたのチームと5チームの6チームで戦う。あなたは各チームと2試合ずつ、全10試合
// ほかのチームどうしの試合は、あなたの試合のあとに結果だけを決める
// 順位表と選手の通算成績はこの端末（localStorage）に保存する
const League = {
    STORAGE_KEY: 'baseball-league-v1',
    HISTORY_KEY: 'baseball-league-history-v1', // 終わったシーズンの記録（新しいシーズンを始めても消さない）
    TEAM_COUNT: 6,
    ROUNDS: 2, // 各チームと何試合ずつするか（決めないときの数）
    ROUND_CHOICES: [1, 2, 4], // 選べる数（5試合・10試合・20試合）

    data: null,

    load() {
        try {
            const raw = localStorage.getItem(this.STORAGE_KEY);
            this.data = raw ? JSON.parse(raw) : null;
        } catch (e) {
            this.data = null;
        }
        // チームが見つからない古いデータは捨てる
        if (this.data && !(this.data.teams || []).every(id => TEAMS.some(t => t.id === id))) this.data = null;
        // 打順がない（前の版の）データは、決まった順にする
        if (this.data && !isValidOrder(this.data.order)) this.data.order = this.defaultOrder();
        // 記録を残す前の版で終わったシーズンも、記録に残す
        if (this.data && this.finished && !this.data.archived) {
            this.archive();
            this.save();
        }
        return this.data;
    },

    defaultOrder() {
        return LINEUP_SLOTS.map((_, i) => i + 1);
    },

    save() {
        try {
            if (this.data) localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.data));
            else localStorage.removeItem(this.STORAGE_KEY);
        } catch (e) { /* 保存できなくても遊べるようにする */ }
    },

    team(id) {
        return TEAMS.find(t => t.id === id);
    },

    // 新しいシーズンを始める（相手の5チームはランダム）
    // rounds: 各チームと何試合ずつするか
    start(playerTeam, rounds = this.ROUNDS) {
        if (!this.ROUND_CHOICES.includes(rounds)) rounds = this.ROUNDS;
        const others = TEAMS.filter(t => t.id !== playerTeam.id).map(t => t.id);
        for (let i = others.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [others[i], others[j]] = [others[j], others[i]];
        }
        const rivals = others.slice(0, this.TEAM_COUNT - 1);
        // 日程：相手を順番に回る。2巡目は順番を変える
        const schedule = [];
        for (let r = 0; r < rounds; r++) {
            const order = r % 2 === 0 ? rivals.slice() : rivals.slice().reverse();
            schedule.push(...order);
        }
        const teams = [playerTeam.id, ...rivals];
        const records = {};
        teams.forEach(id => { records[id] = { w: 0, l: 0, d: 0, rf: 0, ra: 0 }; });
        this.data = { teamId: playerTeam.id, teams, schedule, played: 0, records, batting: {}, log: [], order: this.defaultOrder() };
        this.save();
        return this.data;
    },

    get active() {
        return !!this.data;
    },

    get finished() {
        return !!this.data && this.data.played >= this.data.schedule.length;
    },

    // 次の試合の相手
    nextOpponent() {
        if (!this.data || this.finished) return null;
        return this.team(this.data.schedule[this.data.played]);
    },

    // 試合の結果をつける
    addResult(home, away, homeRuns, awayRuns) {
        const h = this.data.records[home], a = this.data.records[away];
        h.rf += homeRuns; h.ra += awayRuns;
        a.rf += awayRuns; a.ra += homeRuns;
        if (homeRuns > awayRuns) { h.w++; a.l++; } else if (homeRuns < awayRuns) { h.l++; a.w++; } else { h.d++; a.d++; }
    },

    // ほかのチームどうしの試合の点（打撃力と相手の投手力でだいたい決める）
    simRuns(bat, pit) {
        const b = bat.stats.batting, p = pit.stats.pitching;
        const base = 3.5 + ((b.contact + b.power) / 2 - (p.velocity + p.movement + p.control) / 3) * 0.08;
        let runs = 0;
        // 9回の攻撃で、1回ごとに点が入るかを決める
        for (let i = 0; i < 9; i++) {
            if (Math.random() < base / 9 * 0.75) runs += Math.random() < 0.25 ? 2 : 1;
            if (Math.random() < 0.03) runs += 2; // ときどき大量点
        }
        return runs;
    },

    // 選手の通算成績に、この試合の成績を足す
    addBatting(team, lineup) {
        lineup.forEach(b => {
            // 選手の番号（id）で記録する。打順を組み替えても同じ選手の成績になる
            const key = `${team.id}:${b.id}`;
            const s = this.data.batting[key] || (this.data.batting[key] = { team: team.id, name: b.name, id: b.id, slot: b.slot, g: 0, ab: 0, h: 0, hr: 0, rbi: 0 });
            s.name = b.name;
            s.id = b.id;
            s.slot = b.slot;
            s.pos = b.posName;
            if (b.pa > 0) s.g++;
            s.ab += b.ab; s.h += b.h; s.hr += b.hr; s.rbi += b.rbi;
        });
    },

    // 投手の通算成績に、この試合の成績を足す。stats: Game.pstats[side]、dec: Game.pitchingDecisions()
    addPitching(team, side, stats, dec) {
        if (!this.data.pitching) this.data.pitching = {};
        Object.values(stats || {}).forEach(p => {
            const key = `${team.id}:${p.id}`;
            const s = this.data.pitching[key] || (this.data.pitching[key] = { team: team.id, id: p.id, name: p.name, role: p.role, g: 0, outs: 0, r: 0, h: 0, hr: 0, k: 0, bb: 0, w: 0, l: 0, sv: 0 });
            s.name = p.name;
            s.g++;
            s.outs += p.outs; s.r += p.r; s.h += p.h; s.hr += p.hr; s.k += p.k; s.bb += p.bb;
            if (dec && dec.win.side === side && dec.win.id === p.id) s.w++;
            if (dec && dec.loss.side === side && dec.loss.id === p.id) s.l++;
            if (dec && dec.save && dec.save.side === side && dec.save.id === p.id) s.sv++;
        });
    },

    // 防御率（9イニングあたりの失点）。投球回が0なら null
    era(s) {
        return s && s.outs > 0 ? s.r * 27 / s.outs : null;
    },

    formatEra(s) {
        const v = this.era(s);
        return v === null ? '-.--' : v.toFixed(2);
    },

    // 投球回（例：5回2/3）
    formatInnings(outs) {
        const n = Math.floor(outs / 3), r = outs % 3;
        return r ? `${n} ${r}/3` : String(n);
    },

    // 投手の通算成績。id は投手の番号
    pitcherSeason(teamId, id) {
        if (!this.data || !this.data.pitching) return null;
        return this.data.pitching[`${teamId}:${id}`] || null;
    },

    // 投手タイトル（最多勝・最優秀防御率・最多奪三振）。防御率は投球回が試合数以上の投手から
    pitchingLeaders() {
        if (!this.data || !this.data.pitching) return null;
        const all = Object.values(this.data.pitching);
        if (!all.length) return null;
        const games = (id) => (id === this.data.teamId ? this.data.played : this.data.log.filter(l => l.opp === id).length);
        const pick = (list, key) => list.reduce((a, b) => (key(b) > key(a) ? b : a), list[0]);
        const qualified = all.filter(s => games(s.team) > 0 && s.outs >= games(s.team) * 3);
        const w = pick(all, s => s.w), k = pick(all, s => s.k);
        return {
            w: w.w > 0 ? w : null,
            era: qualified.length ? pick(qualified, s => -this.era(s)) : null,
            k: k.k > 0 ? k : null
        };
    },

    // MVP（シーズンが終わったら）。あなたのチームが優勝したら「リーグMVP」、そうでなければ「チームMVP」
    // 戻り値: { label, kind: 'bat'|'pit', s（成績）, team, titles: ['本塁打王', …], line（成績の1行） }
    mvp() {
        if (!this.data || !this.finished) return null;
        const me = this.data.teamId;
        const champ = this.standings()[0].id;
        // 1年を通した記録が残るのはあなたのチームだけなので、あなたのチームから選ぶ
        const teamId = me;
        const label = champ === me ? 'リーグMVP' : 'チームMVP';
        const bl = this.leaders() || {}, pl = this.pitchingLeaders() || {};
        const titlesOf = (s) => [
            bl.avg === s ? '首位打者' : '', bl.hr === s ? '本塁打王' : '', bl.rbi === s ? '打点王' : '',
            pl.w === s ? '最多勝' : '', pl.era === s ? '最優秀防御率' : '', pl.k === s ? '最多奪三振' : ''
        ].filter(Boolean);
        const games = Math.max(1, this.data.played);
        // 活躍の点数：打者は安打・本塁打・打点と打率、投手は勝ち・セーブ・投球回・奪三振（失点は引く）。タイトル1つで大きく足す
        const bat = Object.values(this.data.batting).filter(s => s.team === teamId).map(s => ({
            kind: 'bat', s, titles: titlesOf(s),
            score: s.h * 1 + s.hr * 4 + s.rbi * 2 + (s.ab >= games * 2 ? (s.h / s.ab - 0.25) * 40 : 0)
        }));
        const pit = Object.values(this.data.pitching || {}).filter(s => s.team === teamId).map(s => ({
            kind: 'pit', s, titles: titlesOf(s),
            score: s.w * 6 + s.sv * 4 + s.outs / 3 * 1.2 + s.k * 0.5 - s.r * 1.5
        }));
        const all = bat.concat(pit).map(c => ({ ...c, score: c.score + c.titles.length * 12 }));
        if (!all.length) return null;
        const best = all.reduce((a, b) => (b.score > a.score ? b : a));
        const s = best.s;
        const line = best.kind === 'bat'
            ? `打率${this.formatAvg(s.ab ? s.h / s.ab : null)}　${s.hr}本塁打　${s.rbi}打点`
            : `${s.w}勝${s.l}敗${s.sv ? s.sv + 'セーブ' : ''}　防御率${this.formatEra(s)}　${s.k}奪三振`;
        return { label, kind: best.kind, s, team: this.team(teamId), titles: best.titles, line };
    },

    // MVPのカードのHTML
    mvpHtml() {
        const m = this.mvp();
        if (!m) return '';
        const role = m.kind === 'bat' ? (m.s.pos || '') : (m.s.role || '投手');
        return `<div class="lg-mvp">
            <div class="lg-mvp-label">🏅 ${m.label}</div>
            <div class="lg-mvp-name">${this.escape(m.s.name)}<small>${this.escape(m.team.nickname)}・${this.escape(role)}</small></div>
            <div class="lg-mvp-line">${m.line}</div>
            ${m.titles.length ? `<div class="lg-mvp-titles">${m.titles.join('・')}</div>` : ''}
        </div>`;
    },

    // あなたのチームの投手の通算成績（先発・中継ぎ・抑えの順）
    teamPitching() {
        if (!this.data || !this.data.pitching) return [];
        const me = this.data.teamId;
        return Object.values(this.data.pitching).filter(s => s.team === me).sort((a, b) => a.id - b.id);
    },

    // あなたの試合が終わったとき（Game.endGame から呼ぶ）。ほかの試合も進めて保存する
    // 戻り値: { won, lost, draw, otherGames: [{home, away, hr, ar}], rank, finished }
    recordGame(game) {
        if (!this.data) return null;
        const me = this.data.teamId;
        const opp = game.cpuTeam.id;
        const hs = game.score.home, as = game.score.away;
        this.addResult(me, opp, hs, as);
        this.addBatting(game.playerTeam, game.lineup.home);
        this.addBatting(game.cpuTeam, game.lineup.away);
        if (game.pstats) {
            const dec = game.pitchingDecisions();
            this.addPitching(game.playerTeam, 'home', game.pstats.home, dec);
            this.addPitching(game.cpuTeam, 'away', game.pstats.away, dec);
        }
        // 残りの4チームで2試合
        const rest = this.data.teams.filter(id => id !== me && id !== opp);
        const shift = this.data.played % rest.length;
        const rot = rest.slice(shift).concat(rest.slice(0, shift));
        const otherGames = [];
        for (let i = 0; i + 1 < rot.length; i += 2) {
            const home = rot[i], away = rot[i + 1];
            let hr = this.simRuns(this.team(home), this.team(away));
            let ar = this.simRuns(this.team(away), this.team(home));
            // 同点は延長でたいてい決着する（引き分けは2割ほど）
            if (hr === ar && Math.random() < 0.8) { if (Math.random() < 0.5) hr++; else ar++; }
            this.addResult(home, away, hr, ar);
            otherGames.push({ home, away, hr, ar });
        }
        this.data.log.push({ opp, hs, as });
        this.data.played++;
        if (this.finished) this.archive();
        this.save();
        return { won: hs > as, lost: hs < as, draw: hs === as, otherGames, rank: this.rankOf(me), finished: this.finished };
    },

    winPct(r) {
        return r.w + r.l > 0 ? r.w / (r.w + r.l) : 0;
    },

    // 順位表（勝率、同じなら勝ち数、得失点差の順）
    standings() {
        if (!this.data) return [];
        const rows = this.data.teams.map(id => ({ id, team: this.team(id), ...this.data.records[id] }));
        rows.sort((a, b) => this.winPct(b) - this.winPct(a) || b.w - a.w || (b.rf - b.ra) - (a.rf - a.ra));
        const top = rows[0];
        rows.forEach((r, i) => {
            r.rank = i + 1;
            r.gb = ((top.w - r.w) + (r.l - top.l)) / 2;
        });
        return rows;
    },

    // 次の試合の前の状況（試合前の実況に使う）
    situation() {
        if (!this.data || this.finished) return null;
        const d = this.data;
        const me = d.teamId;
        const total = d.schedule.length;
        const rem = total - d.played; // この試合を含めた残り試合（どのチームも同じ数）
        const rows = this.standings();
        const mine = rows.find(r => r.id === me);
        const opp = this.nextOpponent();
        const oppRow = rows.find(r => r.id === opp.id);
        const pct = (w, l) => (w + l > 0 ? w / (w + l) : 0);
        const rivals = rows.filter(r => r.id !== me);
        // 残りを全部勝ったときの、ほかのチームの一番いい勝率／全部負けたときの一番悪い勝率
        const rivalBest = Math.max(...rivals.map(r => pct(r.w + rem, r.l)));
        const rivalWorst = Math.max(...rivals.map(r => pct(r.w, r.l + rem)));
        // マジック：残り試合でいくつ勝てば（ほかが全部勝っても）1位が決まるか
        let magic = null;
        for (let k = 1; k <= rem; k++) {
            if (pct(mine.w + k, mine.l + rem - k) > rivalBest) { magic = k; break; }
        }
        // 残りを全部勝っても1位に届かない／この試合に負けると届かなくなる
        const eliminated = pct(mine.w + rem, mine.l) < rivalWorst;
        const lastChance = !eliminated && pct(mine.w + rem - 1, mine.l + 1) < rivalWorst;
        const second = rows.find(r => r.id !== mine.id && r.rank === 2) || rows[1];
        return {
            gameNo: d.played + 1, total, first: d.played === 0, last: rem === 1,
            rank: mine.rank, w: mine.w, l: mine.l, d: mine.d,
            gb: mine.gb, lead: mine.rank === 1 && second ? second.gb : 0,
            oppName: opp.name, oppRank: oppRow ? oppRow.rank : 0,
            topBattle: d.played > 0 && [mine.rank, oppRow && oppRow.rank].sort().join() === '1,2',
            magic, eliminated, lastChance
        };
    },

    // 選手のシーズン成績と、タイトル争いでトップか（打席の実況に使う）。id は選手の番号
    playerSeason(teamId, id) {
        if (!this.data) return null;
        const s = this.data.batting[`${teamId}:${id}`];
        if (!s || !s.ab) return null;
        const lead = this.leaders() || {};
        return {
            ab: s.ab, h: s.h, hr: s.hr, rbi: s.rbi, avg: s.h / s.ab,
            avgTop: lead.avg === s, hrTop: lead.hr === s && s.hr > 0, rbiTop: lead.rbi === s && s.rbi > 0,
            mine: teamId === this.data.teamId
        };
    },

    rankOf(id) {
        const row = this.standings().find(r => r.id === id);
        return row ? row.rank : 0;
    },

    // あなたのチームの選手の通算成績（打順の順）
    teamBatting() {
        if (!this.data) return [];
        const me = this.data.teamId;
        const order = this.data.order || this.defaultOrder();
        const pos = (s) => order.indexOf(s.id || s.slot);
        return Object.values(this.data.batting).filter(s => s.team === me).sort((a, b) => pos(a) - pos(b));
    },

    // 打撃タイトル（首位打者・本塁打王・打点王）。打率は打数が試合数×2以上の選手から
    leaders() {
        if (!this.data) return null;
        const all = Object.values(this.data.batting);
        // そのチームの、記録が残っている試合数（相手チームはあなたとの試合だけ）
        const games = (id) => (id === this.data.teamId ? this.data.played : this.data.log.filter(l => l.opp === id).length);
        const pick = (list, key) => list.reduce((a, b) => (key(b) > key(a) ? b : a), list[0]);
        const qualified = all.filter(s => games(s.team) > 0 && s.ab >= games(s.team) * 2);
        const avg = (s) => (s.ab ? s.h / s.ab : 0);
        return {
            avg: qualified.length ? pick(qualified, avg) : null,
            hr: all.length ? pick(all, s => s.hr) : null,
            rbi: all.length ? pick(all, s => s.rbi) : null
        };
    },

    // いまの打者の通算打率（試合中の表示に使う）。id は選手の番号
    seasonAverage(teamId, id) {
        if (!this.data) return null;
        const s = this.data.batting[`${teamId}:${id}`];
        return s && s.ab > 0 ? s.h / s.ab : null;
    },

    formatAvg(v) {
        return v === null || v === undefined ? '---' : v.toFixed(3).replace(/^0/, '');
    },

    reset() {
        this.data = null;
        this.save();
    },

    // ===== これまでの記録 =====
    loadHistory() {
        try {
            const list = JSON.parse(localStorage.getItem(this.HISTORY_KEY) || '[]');
            return Array.isArray(list) ? list : [];
        } catch (e) {
            return [];
        }
    },

    saveHistory(list) {
        try { localStorage.setItem(this.HISTORY_KEY, JSON.stringify(list)); } catch (e) { /* 保存できなくても遊べる */ }
    },

    // 終わったシーズンを記録に残す（1シーズンに1回だけ）
    archive() {
        if (!this.data || !this.finished || this.data.archived) return;
        const me = this.data.teamId;
        const r = this.data.records[me];
        const rows = this.standings();
        const m = this.mvp();
        const bl = this.leaders() || {}, pl = this.pitchingLeaders() || {};
        // あなたのチームの選手が取ったタイトル
        const titles = [
            ['首位打者', bl.avg, s => this.formatAvg(s.h / s.ab)], ['本塁打王', bl.hr, s => `${s.hr}本`], ['打点王', bl.rbi, s => `${s.rbi}打点`],
            ['最多勝', pl.w, s => `${s.w}勝`], ['最優秀防御率', pl.era, s => this.formatEra(s)], ['最多奪三振', pl.k, s => `${s.k}個`]
        ].filter(([label, s]) => s && s.team === me && (label !== '本塁打王' || s.hr > 0) && (label !== '打点王' || s.rbi > 0))
            .map(([label, s, val]) => ({ label, name: s.name, value: val(s) }));
        const list = this.loadHistory();
        const d = new Date();
        list.push({
            no: list.length + 1,
            date: `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`,
            teamId: me,
            games: this.data.schedule.length,
            rank: this.rankOf(me),
            w: r.w, l: r.l, d: r.d,
            champion: rows[0].id,
            mvp: m ? { label: m.label, name: m.s.name, line: m.line } : null,
            titles
        });
        this.saveHistory(list);
        this.data.archived = true;
    },

    // これまでの記録のHTML（新しいシーズンが上）
    historyHtml() {
        const list = this.loadHistory();
        if (!list.length) return '<p class="hs-empty">まだ記録はありません。シーズン戦を最後まで戦うと、ここに残ります。</p>';
        const wins = list.filter(h => h.rank === 1).length;
        const tw = list.reduce((n, h) => n + h.w, 0), tl = list.reduce((n, h) => n + h.l, 0), td = list.reduce((n, h) => n + h.d, 0);
        const best = Math.min(...list.map(h => h.rank));
        const summary = `<div class="hs-summary">
            <div><span>シーズン</span><b>${list.length}</b></div>
            <div><span>優勝</span><b>${wins}回</b></div>
            <div><span>通算</span><b>${tw}勝${tl}敗${td ? td + '分' : ''}</b></div>
            <div><span>最高順位</span><b>${best}位</b></div>
        </div>`;
        const items = list.slice().reverse().map(h => {
            const t = this.team(h.teamId) || { logo: '', name: h.teamId };
            const champ = this.team(h.champion);
            const head = h.rank === 1 ? '🏆 優勝' : `${h.rank}位`;
            return `<div class="hs-item${h.rank === 1 ? ' hs-win' : ''}">
                <div class="hs-top"><span class="hs-no">第${h.no}シーズン</span><span class="hs-date">${this.escape(h.date)}・全${h.games}試合</span></div>
                <div class="hs-main"><span class="hs-rank">${head}</span><span>${t.logo} ${this.escape(t.name)}</span><span class="hs-rec">${h.w}勝${h.l}敗${h.d ? h.d + '分' : ''}</span></div>
                ${h.rank !== 1 && champ ? `<div class="hs-line">優勝：${champ.logo} ${this.escape(champ.name)}</div>` : ''}
                ${h.mvp ? `<div class="hs-line">🏅 ${this.escape(h.mvp.label)}：${this.escape(h.mvp.name)}（${this.escape(h.mvp.line)}）</div>` : ''}
                ${h.titles.length ? `<div class="hs-line">タイトル：${h.titles.map(x => `${x.label} ${this.escape(x.name)}（${this.escape(x.value)}）`).join('、')}</div>` : ''}
            </div>`;
        }).join('');
        return summary + items;
    },

    // ===== 画面 =====
    escape(text) {
        return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    // 順位表のHTML
    standingsHtml() {
        const me = this.data.teamId;
        const rows = this.standings().map(r => `
            <tr class="${r.id === me ? 'lg-me' : ''}">
                <td>${r.rank}</td>
                <td class="lg-team"><span class="lg-logo" style="background:${r.team.color}">${r.team.logo}</span>${this.escape(r.team.nickname)}</td>
                <td>${r.w + r.l + r.d}</td><td>${r.w}</td><td>${r.l}</td><td>${r.d}</td>
                <td>${this.formatAvg(r.w + r.l ? this.winPct(r) : null)}</td>
                <td>${r.rank === 1 ? '-' : r.gb.toFixed(1).replace(/\.0$/, '')}</td>
            </tr>`).join('');
        return `<table class="ranking-table lg-table">
            <tr><th>順位</th><th>チーム</th><th>試合</th><th>勝</th><th>負</th><th>分</th><th>勝率</th><th>差</th></tr>${rows}</table>`;
    },

    // あなたのチームの選手の通算成績のHTML
    battingHtml() {
        const list = this.teamBatting();
        if (!list.length) return '';
        const rows = list.map(s => `
            <tr><td>${(this.data.order || this.defaultOrder()).indexOf(s.id || s.slot) + 1}</td><td class="lg-name">${this.escape(s.name)}</td>
            <td>${this.formatAvg(s.ab ? s.h / s.ab : null)}</td><td>${s.ab}</td><td>${s.h}</td><td>${s.hr}</td><td>${s.rbi}</td></tr>`).join('');
        return `<div class="ranking-heading">チームの打撃成績（通算）</div>
            <table class="ranking-table lg-table">
            <tr><th>打順</th><th>選手</th><th>打率</th><th>打数</th><th>安打</th><th>本塁打</th><th>打点</th></tr>${rows}</table>`;
    },

    pitchingHtml() {
        const list = this.teamPitching();
        if (!list.length) return '';
        const rows = list.map(s => `
            <tr><td class="lg-name">${this.escape(s.name)}<small>${this.escape(s.role || '')}</small></td>
            <td>${s.g}</td><td>${s.w}-${s.l}${s.sv ? `<small>${s.sv}S</small>` : ''}</td><td>${this.formatInnings(s.outs)}</td><td>${this.formatEra(s)}</td><td>${s.k}</td></tr>`).join('');
        return `<div class="ranking-heading">チームの投手成績（通算）</div>
            <table class="ranking-table lg-table lg-pitching">
            <tr><th>投手</th><th>登板</th><th>勝-敗</th><th>投球回</th><th>防御率</th><th>奪三振</th></tr>${rows}</table>`;
    },

    // 打撃タイトル争いのHTML
    leadersHtml() {
        const ld = this.leaders();
        if (!ld || !this.data.played) return '';
        const who = (s) => `${this.escape(s.name)}（${this.escape(this.team(s.team).nickname)}）`;
        const rows = [
            ld.avg ? `<div class="lg-leader"><span>首位打者</span><b>${who(ld.avg)}</b><span>${this.formatAvg(ld.avg.h / ld.avg.ab)}</span></div>` : '',
            ld.hr && ld.hr.hr ? `<div class="lg-leader"><span>本塁打王</span><b>${who(ld.hr)}</b><span>${ld.hr.hr}本</span></div>` : '',
            ld.rbi && ld.rbi.rbi ? `<div class="lg-leader"><span>打点王</span><b>${who(ld.rbi)}</b><span>${ld.rbi.rbi}打点</span></div>` : ''
        ].join('');
        const pl = this.pitchingLeaders() || {};
        const prows = [
            pl.w ? `<div class="lg-leader"><span>最多勝</span><b>${who(pl.w)}</b><span>${pl.w.w}勝</span></div>` : '',
            pl.era ? `<div class="lg-leader"><span>防御率</span><b>${who(pl.era)}</b><span>${this.formatEra(pl.era)}</span></div>` : '',
            pl.k ? `<div class="lg-leader"><span>奪三振</span><b>${who(pl.k)}</b><span>${pl.k.k}個</span></div>` : ''
        ].join('');
        if (rows || prows) return `<div class="ranking-heading">${this.finished ? 'タイトル' : 'タイトル争い'}</div><div class="lg-leaders">${rows}${prows}</div>`;
        return '';
    },

    // ===== 打順の組み替え =====
    // 選手を2人続けてタップすると入れ替わる。決定するまで保存しない
    editOrder: null,
    editPick: null,

    openLineup() {
        this.editOrder = (this.data.order || this.defaultOrder()).slice();
        this.editPick = null;
        this.renderLineup();
    },

    tapLineup(index) {
        if (this.editPick === null) {
            this.editPick = index;
        } else {
            if (this.editPick !== index) {
                const o = this.editOrder;
                [o[this.editPick], o[index]] = [o[index], o[this.editPick]];
            }
            this.editPick = null;
        }
        this.renderLineup();
    },

    resetLineup() {
        this.editOrder = this.defaultOrder();
        this.editPick = null;
        this.renderLineup();
    },

    saveLineup() {
        if (isValidOrder(this.editOrder)) {
            this.data.order = this.editOrder.slice();
            this.save();
        }
        this.editPick = null;
    },

    renderLineup() {
        const body = document.getElementById('lineup-body');
        if (!body || !this.data) return;
        const players = buildLineup(this.team(this.data.teamId));
        const hint = this.editPick === null ? '入れ替えたい選手を2人、続けてタップしてください'
            : `${this.editPick + 1}番 ${this.escape(players[this.editOrder[this.editPick] - 1].name)} と入れ替える選手をタップしてください`;
        const rows = this.editOrder.map((id, i) => {
            const p = players[id - 1];
            const s = this.data.batting[`${this.data.teamId}:${id}`];
            const avg = s && s.ab ? this.formatAvg(s.h / s.ab) : '---';
            const marks = [p.speed >= 80 ? '俊足' : '', p.power >= 90 ? '長打' : '', p.contact >= 83 ? 'ミート' : ''].filter(m => m && m !== p.type).join('・');
            return `<button class="lu-edit-row${this.editPick === i ? ' picked' : ''}" data-index="${i}">
                <span class="lu-edit-slot">${i + 1}</span>
                <span class="lu-edit-pos">${p.pos}</span>
                <span class="lu-edit-name">${this.escape(p.name)}<small>${this.escape(p.type)}${marks ? '／' + marks : ''}</small></span>
                <span class="lu-edit-avg">${avg}<small>${s ? `${s.hr}本 ${s.rbi}点` : ''}</small></span>
            </button>`;
        }).join('');
        body.innerHTML = `<p class="lu-edit-hint">${hint}</p>${rows}`;
        body.querySelectorAll('.lu-edit-row').forEach(btn => {
            btn.addEventListener('click', () => this.tapLineup(Number(btn.dataset.index)));
        });
    },

    // シーズン戦の画面を描く
    render() {
        const body = document.getElementById('league-body');
        const next = document.getElementById('btn-league-next');
        if (!body || !this.data) return;
        const me = this.team(this.data.teamId);
        const total = this.data.schedule.length;
        let head;
        if (this.finished) {
            const rank = this.rankOf(this.data.teamId);
            head = `<div class="lg-head lg-final">${rank === 1 ? '🏆 優勝！おめでとうございます！' : `シーズン終了　${rank}位`}</div>`;
        } else {
            const opp = this.nextOpponent();
            head = `<div class="lg-head">第${this.data.played + 1}戦（全${total}試合）<br>
                <span class="lg-vs">${this.escape(opp.nickname)} ${opp.logo} vs ${me.logo} ${this.escape(me.nickname)}</span></div>`;
        }
        body.innerHTML = head + (this.finished ? this.mvpHtml() : '') + this.standingsHtml() + this.leadersHtml() + this.battingHtml() + this.pitchingHtml();
        if (next) next.classList.toggle('hidden', this.finished);
    }
};
