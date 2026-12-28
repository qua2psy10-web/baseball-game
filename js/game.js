// メインゲームロジック
// 表（away）= CPUチームの攻撃（自動進行）、裏（home）= プレイヤーの攻撃（タップで打つ）
const Game = {
    // 状態: idle, windup, pitching, result, cpu, over
    state: 'idle',
    inning: 1,
    isTop: true,
    _outs: 0,
    // アウトが増えたら、守っている側のいまの投手のアウト（投球回）に数える
    get outs() { return this._outs; },
    set outs(v) {
        if (v > this._outs && this.pstats) {
            const st = this.pitcherStat(this.isTop ? 'home' : 'away');
            if (st) st.outs += v - this._outs;
        }
        this._outs = v;
    },
    balls: 0,
    strikes: 0,
    score: { away: 0, home: 0 },
    hits: { away: 0, home: 0 },
    errors: { away: 0, home: 0 },

    // チーム
    playerTeam: null,
    cpuTeam: null,

    // 投球データ
    currentPitch: null,
    pitchType: 'fastball',

    // 打者データ
    swingQuality: 0,

    // 走者
    runners: { first: null, second: null, third: null },

    // 予約中のタイマー（新しい試合を始めるときにまとめて止める）
    timers: [],
    messageTimer: null,
    timingRaf: null,

    // ゲーム設定
    settings: {
        volume: 0.7,
        difficulty: 'normal',
        innings: 9,
        pitchMode: 'manual', // manual: 守備時は自分で投げる / auto: 相手の攻撃をおまかせで進める
        crowd: true,         // 歓声・応援の音
        commentary: true,    // ホームランの実況ボイス
        calledGame: true,    // コールドゲーム（10点差）
        extraInnings: true,  // 同点なら延長戦（最大3イニング）
        tiebreak: true,      // 延長は無死一・二塁から始めるタイブレーク
        hrSpeed: 'slow'      // ホームランコンテストで前回選んだ球速
    },

    // ゲームモード: season（試合）, practice（練習）, homerun（ホームランコンテスト）
    mode: 'season',
    HR_CONTEST_OUTS: 10,
    // ホームランコンテストの球速（kmh: 表示する球速の範囲）
    HR_SPEEDS: {
        slow:   { label: '打ちごろ', kmh: [115, 125] },
        normal: { label: '普通',     kmh: [135, 145] },
        fast:   { label: '速い',     kmh: [150, 160] }
    },
    hrSpeed: 'slow',
    // 練習・ホームランコンテストの成績
    modeStats: null,

    // 投球モード用
    pitchCount: 0,      // 自チーム投手の投球数
    recentPitches: [],  // 直近の球種（同じ球種が続くと打たれやすい）
    aim: null,

    // 難易度ごとのパラメータ
    // pitchMs: 投球がホームに届くまでの時間、window: タイミングの許容幅、cpuPower: CPU打線の強さ
    difficultyTable: {
        easy:    { pitchMs: 1100, window: 1.4, strikeRate: 0.65, cpuPower: 0.75 },
        normal:  { pitchMs: 900,  window: 1.0, strikeRate: 0.58, cpuPower: 1.0 },
        hard:    { pitchMs: 750,  window: 0.8, strikeRate: 0.52, cpuPower: 1.15 },
        allstar: { pitchMs: 620,  window: 0.65, strikeRate: 0.5, cpuPower: 1.3 }
    },

    get diff() {
        return this.difficultyTable[this.settings.difficulty] || this.difficultyTable.normal;
    },

    // 初期化
    init() {
        this.loadSettings();
        this.initEventListeners();
    },

    // 設定読み込み（保存済みの値があれば画面にも反映する）
    loadSettings() {
        try {
            const saved = JSON.parse(localStorage.getItem('baseball_settings') || 'null');
            if (saved) Object.assign(this.settings, saved);
        } catch (e) {
            console.warn('Failed to load settings');
        }

        const volume = document.getElementById('setting-volume');
        const difficulty = document.getElementById('setting-difficulty');
        const innings = document.getElementById('setting-innings');

        if (volume) {
            volume.value = Math.round(this.settings.volume * 100);
            volume.addEventListener('input', (e) => {
                this.settings.volume = parseInt(e.target.value, 10) / 100;
                AudioSystem.setVolume(this.settings.volume);
                Commentary.volume = this.settings.volume;
                this.saveSettings();
            });
        }

        if (difficulty) {
            difficulty.value = this.settings.difficulty;
            difficulty.addEventListener('change', (e) => {
                this.settings.difficulty = e.target.value;
                this.saveSettings();
            });
        }

        if (innings) {
            innings.value = String(this.settings.innings);
            innings.addEventListener('change', (e) => {
                this.settings.innings = parseInt(e.target.value, 10);
                this.saveSettings();
            });
        }

        const crowd = document.getElementById('setting-crowd');
        if (crowd) {
            crowd.value = this.settings.crowd ? 'on' : 'off';
            crowd.addEventListener('change', (e) => {
                this.settings.crowd = e.target.value === 'on';
                this.saveSettings();
            });
        }

        const commentary = document.getElementById('setting-commentary');
        if (commentary) {
            commentary.value = this.settings.commentary ? 'on' : 'off';
            commentary.addEventListener('change', (e) => {
                this.settings.commentary = e.target.value === 'on';
                Commentary.enabled = this.settings.commentary;
                if (!Commentary.enabled) Commentary.stop();
                this.saveSettings();
            });
        }

        const extra = document.getElementById('setting-extra');
        if (extra) {
            extra.value = this.settings.extraInnings === false ? 'off' : 'on';
            extra.addEventListener('change', (e) => {
                this.settings.extraInnings = e.target.value === 'on';
                this.saveSettings();
            });
        }

        const tiebreak = document.getElementById('setting-tiebreak');
        if (tiebreak) {
            tiebreak.value = this.settings.tiebreak === false ? 'off' : 'on';
            tiebreak.addEventListener('change', (e) => {
                this.settings.tiebreak = e.target.value === 'on';
                this.saveSettings();
            });
        }

        const called = document.getElementById('setting-called');
        if (called) {
            called.value = this.settings.calledGame === false ? 'off' : 'on';
            called.addEventListener('change', (e) => {
                this.settings.calledGame = e.target.value === 'on';
                this.saveSettings();
            });
        }

        const pitchMode = document.getElementById('setting-pitchmode');
        if (pitchMode) {
            pitchMode.value = this.settings.pitchMode;
            pitchMode.addEventListener('change', (e) => {
                this.settings.pitchMode = e.target.value;
                this.saveSettings();
            });
        }

        AudioSystem.setVolume(this.settings.volume);
        Commentary.volume = this.settings.volume;
        Commentary.enabled = this.settings.commentary !== false;
    },

    // 設定保存
    saveSettings() {
        try {
            localStorage.setItem('baseball_settings', JSON.stringify(this.settings));
        } catch (e) {
            console.warn('Failed to save settings');
        }
    },

    // イベントリスナー
    initEventListeners() {
        const container = document.getElementById('game-container');
        if (container) {
            // pointerdown はマウスとタッチの両方で1回だけ発火する。
            // ボタン上のタップはスイング扱いにしない。
            container.addEventListener('pointerdown', (e) => {
                if (e.target.closest('button')) return;
                AudioSystem.unlock();
                if (this.afterglow) { this.skipAfterglow(); return; }
                this.handleSwing();
            });
        }

        // コース選択（5×5。中央の3×3がストライクゾーン）
        const zone = document.getElementById('pitch-zone');
        if (zone) {
            zone.innerHTML = '';
            for (let row = 0; row < 5; row++) {
                for (let col = 0; col < 5; col++) {
                    const cell = document.createElement('button');
                    const inZone = row >= 1 && row <= 3 && col >= 1 && col <= 3;
                    cell.className = 'zone-cell' + (inZone ? ' strike' : '');
                    cell.addEventListener('click', (e) => {
                        e.stopPropagation();
                        AudioSystem.unlock();
                        this.userPitch(col - 2, row - 2);
                    });
                    zone.appendChild(cell);
                }
            }
            const marker = document.createElement('div');
            marker.id = 'pitch-marker';
            marker.className = 'hidden';
            zone.appendChild(marker);
        }

        const btnPickoff = document.getElementById('btn-pickoff');
        if (btnPickoff) btnPickoff.addEventListener('click', (e) => {
            e.stopPropagation();
            AudioSystem.unlock();
            this.playerPickoff();
        });

        const btnDef = document.getElementById('btn-defsub');
        if (btnDef) btnDef.addEventListener('click', (e) => {
            e.stopPropagation();
            AudioSystem.unlock();
            this.openDefPanel();
        });
        const defPanel = document.getElementById('defsub-panel');
        if (defPanel) defPanel.addEventListener('pointerdown', (e) => e.stopPropagation());
        const btnDefCancel = document.getElementById('btn-defsub-cancel');
        if (btnDefCancel) btnDefCancel.addEventListener('click', (e) => {
            e.stopPropagation();
            this.closeDefPanel();
            if (this.state === 'defsub') { this.state = 'aiming'; this.updatePickoffButton(); }
        });

        const btnPitcher = document.getElementById('btn-pitcher');
        if (btnPitcher) btnPitcher.addEventListener('click', (e) => {
            e.stopPropagation();
            AudioSystem.unlock();
            this.openPitcherPanel();
        });
        const panel = document.getElementById('pitcher-panel');
        if (panel) panel.addEventListener('pointerdown', (e) => e.stopPropagation());
        const btnPitcherCancel = document.getElementById('btn-pitcher-cancel');
        if (btnPitcherCancel) btnPitcherCancel.addEventListener('click', (e) => {
            e.stopPropagation();
            this.closePitcherPanel();
            if (this.state === 'pitcherchange') { this.state = 'aiming'; this.updatePickoffButton(); }
        });

        const btnIbb = document.getElementById('btn-ibb');
        if (btnIbb) btnIbb.addEventListener('click', (e) => {
            e.stopPropagation();
            AudioSystem.unlock();
            this.playerIntentionalWalk();
        });

        const btnPinch = document.getElementById('btn-pinch');
        if (btnPinch) btnPinch.addEventListener('click', (e) => {
            e.stopPropagation();
            AudioSystem.unlock();
            this.openPinchPanel();
        });
        const pinchPanel = document.getElementById('pinch-panel');
        if (pinchPanel) pinchPanel.addEventListener('pointerdown', (e) => e.stopPropagation());
        const btnPinchCancel = document.getElementById('btn-pinch-cancel');
        if (btnPinchCancel) btnPinchCancel.addEventListener('click', (e) => {
            e.stopPropagation();
            this.cancelPinch();
        });

        const btnSteal = document.getElementById('btn-steal');
        const btnBunt = document.getElementById('btn-bunt');
        if (btnSteal) btnSteal.addEventListener('click', () => this.handleSteal());
        if (btnBunt) btnBunt.addEventListener('click', () => this.handleBunt());
        document.querySelectorAll('.speed-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                AudioSystem.unlock();
                this.chooseHrSpeed(btn.dataset.speed);
            });
        });
        document.querySelectorAll('.ranking-tab').forEach(btn => {
            btn.addEventListener('click', () => this.showRankingScreen(btn.dataset.speed));
        });
        const btnQuit = document.getElementById('btn-quit');
        if (btnQuit) btnQuit.addEventListener('click', () => this.quitMode());
    },

    // 遅延実行（試合をやり直したときに古い処理が走らないよう記録しておく）
    later(fn, ms) {
        const id = setTimeout(() => {
            this.timers = this.timers.filter(t => t !== id);
            fn();
        }, ms);
        this.timers.push(id);
        return id;
    },

    clearTimers() {
        this.timers.forEach(id => clearTimeout(id));
        this.timers = [];
        this.afterglow = null;
        this.hideHrBanner();
        if (this.timingRaf) cancelAnimationFrame(this.timingRaf);
        this.timingRaf = null;
    },

    // ゲーム開始（画面を表示してから呼ぶこと。キャンバスの大きさが決まらないため）
    startGame(playerTeam, cpuTeam, mode = this.mode) {
        this.clearTimers();
        Commentary.stop();
        this.mode = mode;
        this.modeStats = { swings: 0, atBats: 0, hits: 0, hr: 0, just: 0, outs: 0, longest: 0, lastTiming: '' };

        this.playerTeam = playerTeam;
        this.cpuTeam = cpuTeam;
        this.state = 'idle';
        this.inning = 1;
        this.isTop = true;
        this.outs = 0;
        this.balls = 0;
        this.strikes = 0;
        this.score = { away: 0, home: 0 };
        this.maxDeficit = 0;         // あなたのチームが一番離されたときの点差（逆転勝ちの判定用）
        this.awayReached = false;    // 相手の走者が一人でも出たか（完全試合の判定用）
        this.noHitSaid = {};         // ノーヒットノーランの実況をした場面
        this.noHitBroken = false;    // 相手の初ヒットの実況をしたか
        this.behindThisPlay = false; // このプレーで点が入る前にリードされていたか
        this.walkOffFlip = false;    // サヨナラの一打がリードされた状態からの逆転だったか
        this.cpuIbbCount = 0;        // この試合で相手に敬遠された数
        this.grandFinale = false;    // サヨナラの花火を見せる時間（ミリ秒）。0/false なら通常
        this.hits = { away: 0, home: 0 };
        this.errors = { away: 0, home: 0 };
        this.runners = { first: null, second: null, third: null };
        this.pitchCount = 0;
        this.recentPitches = [];
        this.pitchType = 'fastball';
        // 投手陣（先発から始める。一度降板した投手は戻れない）
        this.staff = buildPitchingStaff(playerTeam);
        this.pitcher = this.staff[0];
        this.usedPitchers = [0];
        this.tiredSaid = false;
        this.runsAllowed = 0; // いまのあなたの投手が取られた点
        // 控えの野手（代打。一人一打席、一度使ったら戻らない）
        this.bench = buildBench(playerTeam);
        this.usedBench = [];
        this.pinchHitter = null;
        this.closePinchPanel();
        // 相手チームの控えの野手
        this.cpuBench = buildBench(cpuTeam);
        this.cpuUsedBench = [];
        this.cpuPinch = null;
        // 守備固め（home: あなたのチーム / away: 相手チーム。入った選手は最後まで守る）
        this.defBench = { home: buildDefenseBench(playerTeam), away: buildDefenseBench(cpuTeam) };
        this.defIn = { home: [], away: [] };
        this.closeDefPanel();
        // 打順（スタメンの9人。あなたのチームと相手チームで名前が重ならないようにする）
        // シーズン戦では、あなたが組んだ打順を使う
        this.lineup = { home: buildLineup(playerTeam, [], this.leagueMode && League.active ? League.data.order : null) };
        this.lineup.away = buildLineup(cpuTeam, this.lineup.home.map(p => p.name));
        this.order = { home: 0, away: 0 }; // いま打席に立つ打順（0〜8）
        // 相手チームの投手陣
        this.cpuStaff = buildPitchingStaff(cpuTeam);
        this.cpuPitcher = this.cpuStaff[0];
        this.cpuUsed = [0];
        this.cpuPitchCount = 0;
        this.cpuRunsAllowed = 0; // いまの相手投手が取られた点
        // 投手ごとのこの試合の成績（home: あなたのチーム / away: 相手）と、勝ち・負けの投手
        this.pstats = { home: {}, away: {} };
        this.pitcherStat('home');
        this.pitcherStat('away');
        this.leadSide = null;
        this.decision = null;
        this.renderPitchButtons();
        this.closePitcherPanel();

        GameEngine.init();
        GameEngine.resize();
        GameEngine.clearFireworks();
        GameEngine.onFireworkBurst = (big) => AudioSystem.fireworkBurst(big);
        GameEngine.initPlayers(playerTeam, cpuTeam);
        GameEngine.start();

        // 観客のざわめき（練習モードは無観客）
        AudioSystem.crowdStop();
        if (this.settings.crowd && this.mode !== 'practice') AudioSystem.crowdStart();

        this.updateUI();
        // シーズン戦は、試合前にいまの順位や優勝争いを伝える
        if (this.mode === 'season' && this.leagueMode && League.active && this.settings.commentary) {
            const sit = League.situation();
            if (sit) Commentary.seasonGameStart({ ...sit, team: playerTeam.name });
        }
        if (this.mode === 'season') {
            this.startHalfInning();
        } else {
            this.startBattingPractice();
        }
    },

    // 試合を止める（タイトルへ戻るときなど）
    stopGame() {
        this.clearTimers();
        Commentary.stop();
        this.state = 'over';
        GameEngine.stop();
        AudioSystem.crowdStop();
    },

    // 攻撃側
    get battingSide() {
        return this.isTop ? 'away' : 'home';
    },

    get battingTeam() {
        return this.isTop ? this.cpuTeam : this.playerTeam;
    },

    // ハーフイニング開始
    startHalfInning() {
        this.pinchHitter = null;
        this.cpuPinch = null;
        this.outs = 0;
        this.pushWalks = 0; // この回の押し出しの数
        this.resetCount();
        this.runners = { first: null, second: null, third: null };
        // タイブレーク：延長の回は無死一・二塁から
        const tiebreak = this.isTiebreak;
        if (tiebreak) {
            this.runners.first = { name: '', speed: 60, tiebreak: true };
            this.runners.second = { name: '', speed: 60, tiebreak: true };
            if (this.settings.commentary) {
                Commentary.tiebreak({ inning: this.inning, top: this.isTop, team: this.battingTeam.name, mine: !this.isTop });
            }
        }
        const tbLabel = tiebreak ? '（無死一・二塁）' : '';
        GameEngine.resetFielders();
        this.updateUI();

        // 終盤の守備固め。入ったときは表示して、実況を聞き終えてからプレーを始める
        const def = this.tryAutoDefense();
        const defLabel = def === 'away' ? `（${this.cpuTeam.nickname}が守備固め）` : def === 'home' ? '（守備固め）' : '';
        const wait = def ? 5500 : 1600;

        // 応援団はあなたのチームの攻撃中だけ
        if (this.isTop || !this.settings.crowd) AudioSystem.ouenStop();
        else AudioSystem.ouenStart();

        if (this.isTop && this.settings.pitchMode === 'manual') {
            this.state = 'result';
            this.setControls('pitching');
            this.showResult(`${this.extraLabel}${this.inning}回表 守備${tbLabel || '（あなたが投げます）'}`);
            this.later(() => this.readyToPitch(), wait);
        } else if (this.isTop) {
            this.state = 'cpu';
            this.setControls('cpu');
            this.showResult(`${this.extraLabel}${this.inning}回表 ${this.cpuTeam.nickname}の攻撃${tbLabel}${defLabel}`);
            this.later(() => this.cpuAtBat(), wait);
        } else {
            this.state = 'idle';
            this.setControls('batting');
            this.showResult(`${this.extraLabel}${this.inning}回裏 あなたの攻撃${tbLabel}${defLabel}`);
            this.later(() => this.startPitching(), wait);
        }
    },

    // 操作パネルの切り替え
    setControls(mode) {
        const batting = document.getElementById('batting-controls');
        const running = document.getElementById('running-controls');
        const pitching = document.getElementById('pitching-controls');
        const hint = document.querySelector('#batting-controls .control-hint');

        if (pitching) pitching.classList.toggle('hidden', mode !== 'pitching');
        if (batting) batting.classList.toggle('hidden', mode === 'pitching');
        if (running) running.classList.toggle('hidden', mode !== 'batting');
        const season = this.mode === 'season';
        ['btn-steal', 'btn-bunt'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('hidden', !season);
        });
        const quit = document.getElementById('btn-quit');
        if (quit) quit.classList.toggle('hidden', season);
        const sb = document.getElementById('scoreboard');
        if (sb) sb.classList.toggle('hidden', !season);
        const pc = document.getElementById('pitchcount-display');
        if (pc) pc.parentElement.classList.toggle('hidden', !(mode === 'pitching' || ((mode === 'batting' || mode === 'cpu') && season)));
        if (hint) {
            hint.textContent = mode === 'batting'
                ? '球がホームに来た瞬間にタップでスイング！'
                : '相手の攻撃中…';
        }
    },

    resetCount() {
        this.balls = 0;
        this.strikes = 0;
        this.pickoffs = 0; // この打席の牽制の回数
        this.ibbChecked = false; // この打席で相手の敬遠を判定したか
        this.cpuStealChecked = false; // この打席で相手の盗塁を判定したか
        this.cpuChangeChecked = false; // この打席で相手の投手交代を判定したか
        this.autoChangeChecked = false; // この打席で（おまかせの守りの）投手交代を判定したか
        this.cpuPinchChecked = false; // この打席で相手の代打を判定したか
        this.cpuBuntChecked = false; // この打席で相手の送りバントを判定したか
        this.batterIntroduced = false; // この打席の打者を紹介したか
        // 打席の始めの安打数と得点（打席の成績を数えるため）
        this.paStart = this.hits && this.score ? { hits: { ...this.hits }, score: { ...this.score } } : null;
    },

    // いま打席に立っている打者（打順の選手。代打のときも打順の選手を返す）
    get currentBatter() {
        if (!this.lineup) return null;
        const side = this.battingSide;
        return this.lineup[side][this.order[side]];
    },

    // 相手の打者の表示名（結果の表示に使う）
    get cpuBatterTag() {
        if (this.cpuPinch) return `${this.cpuTeam.nickname} 代打${this.cpuPinch.name}`;
        const b = this.mode === 'season' ? this.currentBatter : null;
        return b ? `${this.cpuTeam.nickname} ${b.name}` : this.cpuTeam.nickname;
    },

    // 打席が終わったときに、打者の成績をつけて打順を1つ進める
    recordPlateAppearance(message) {
        if (this.mode !== 'season' || !this.lineup || !this.paStart) return;
        const side = this.battingSide;
        const pinch = side === 'home' ? this.pinchHitter : this.cpuPinch;
        const hit = this.hits[side] > this.paStart.hits[side];
        const runs = Math.max(0, this.score[side] - this.paStart.score[side]);
        const msg = message || '';
        // 投げている投手の成績（代打でも数える）
        const ps = this.pitcherStat(side === 'home' ? 'away' : 'home');
        if (ps) {
            ps.bf++;
            if (hit) ps.h++;
            if (hit && (!message || /ホームラン/.test(msg))) ps.hr++;
            if (/三振|振り逃げ/.test(msg)) ps.k++;
            if (!hit && /フォアボール|デッドボール|死球|敬遠/.test(msg)) ps.bb++;
        }
        // 四死球・敬遠・犠打・犠飛は打数に数えない。エラーの間の得点は打点にしない
        const noAb = !hit && /フォアボール|デッドボール|死球|敬遠|犠牲|送りバント|スクイズ成功|打撃妨害/.test(msg);
        if (!pinch) {
            const b = this.currentBatter;
            b.pa++;
            if (!noAb) b.ab++;
            if (hit) b.h++;
            if (hit && (!message || /ホームラン/.test(msg))) b.hr++;
            if (!/エラー/.test(msg)) b.rbi += runs;
        }
        this.order[side] = (this.order[side] + 1) % 9;
        this.paStart = null;
    },

    // 守っている側（home: あなた / away: 相手）のいまの投手
    pitcherOf(side) {
        return side === 'home' ? this.pitcher : this.cpuPitcher;
    },

    // その側のいまの投手の、この試合の成績（なければ作る。登板した投手はここに入る）
    pitcherStat(side) {
        if (!this.pstats) return null;
        const p = this.pitcherOf(side);
        if (!p) return null;
        const t = this.pstats[side];
        return t[p.id] || (t[p.id] = { id: p.id, name: p.name, role: p.role, outs: 0, r: 0, h: 0, hr: 0, k: 0, bb: 0, bf: 0 });
    },

    // 試合の勝ち・負け・セーブの投手（引き分けは null）
    // 勝ち：最後にリードを奪ったときに投げていた投手 / 負け：そのとき点を取られた投手
    // セーブ：勝ったチームの最後の投手が勝ち投手でなく、3点差以内で逃げ切ったとき
    pitchingDecisions() {
        if (!this.decision || this.score.home === this.score.away) return null;
        const winSide = this.score.home > this.score.away ? 'home' : 'away';
        const d = this.decision;
        if (d.win.side !== winSide) return null;
        const closer = this.pitcherOf(winSide);
        const save = closer && closer.id !== d.win.id && Math.abs(this.score.home - this.score.away) <= 3
            ? { side: winSide, id: closer.id } : null;
        return { win: d.win, loss: d.loss, save };
    },

    // 試合結果の画面に出す「勝 ○○　敗 ○○　S ○○」
    pitchingDecisionHtml() {
        if (this.mode !== 'season' || !this.pstats) return '';
        const dec = this.pitchingDecisions();
        if (!dec) return '';
        const name = (x) => this.escapeHtml((this.pstats[x.side][x.id] || {}).name || '');
        const team = (x) => this.escapeHtml((x.side === 'home' ? this.playerTeam : this.cpuTeam).nickname);
        const parts = [`勝 ${name(dec.win)}（${team(dec.win)}）`, `敗 ${name(dec.loss)}（${team(dec.loss)}）`];
        if (dec.save) parts.push(`S ${name(dec.save)}（${team(dec.save)}）`);
        return `<div class="pitching-decision">${parts.join('　')}</div>`;
    },

    // 打席に入る打者を紹介する（打席の最初の1球の前に1回だけ）
    introduceBatter() {
        if (this.mode !== 'season' || this.batterIntroduced || !this.lineup) return;
        this.batterIntroduced = true;
        this.updateUI();
        const ours = this.battingSide === 'home';
        // 代打は代打の実況で紹介している
        if (!this.settings.commentary || (ours ? this.pinchHitter : this.cpuPinch)) return;
        const b = this.currentBatter;
        Commentary.batterIntro({
            ours, slot: b.slot, name: b.name, posName: b.posName, type: b.type,
            pa: b.pa, ab: b.ab, h: b.h, hr: b.hr, rbi: b.rbi,
            scoring: !!(this.runners.second || this.runners.third),
            team: ours ? '' : this.cpuTeam.name,
            season: this.leagueMode && League.active ? League.playerSeason((ours ? this.playerTeam : this.cpuTeam).id, b.id) : null
        });
    },

    // ===== プレイヤーの打撃 =====

    // 投球開始（ワインドアップ）
    startPitching(noPickoff = false) {
        if (this.isTop || this.state === 'over') return;
        if (this.tryCpuPitcherChange(() => this.startPitching(noPickoff))) return;
        // 相手投手の牽制（一塁か二塁に走者がいるとき。1球の前に続けては投げない）
        if (!noPickoff && this.mode === 'season' && this.pickoffTarget() && (this.pickoffs || 0) < 3 && Math.random() < 0.12) {
            this.cpuPickoff();
            return;
        }
        if (!noPickoff && this.tryBalk()) return;
        if (this.shouldCpuWalk()) { this.intentionalWalk(); return; }
        this.introduceBatter();
        this.state = 'windup';
        GameEngine.resetFielders();
        GameEngine.animations.pitcher.windup = true;
        GameEngine.animations.pitcher.frame = 0;
        this.later(() => this.throwPitch(), 800);
    },

    // 投球
    throwPitch() {
        if (this.state !== 'windup') return;
        this.state = 'pitching';

        const d = this.diff;
        const season = this.mode === 'season' && this.cpuPitcher;
        // 試合では相手投手の持ち球から選ぶ（得意球は多めに投げる）
        const types = season ? [...this.cpuPitcher.pitches, this.cpuPitcher.best] : ['fastball', 'curve', 'slider', 'changeup'];
        const type = types[Math.floor(Math.random() * types.length)];
        const speedFactor = { fastball: 0.9, changeup: 1.2, forkball: 1.1, sinker: 1.0 }[type] || 1.05;
        let duration = d.pitchMs * speedFactor * (0.95 + Math.random() * 0.1);
        let isStrike = Math.random() < d.strikeRate;
        let kmh = Math.round((type === 'fastball' ? 140 : 120) + Math.random() * 15);
        if (season) {
            // 球の速さ・制球は相手投手の能力と疲れで変わる
            const p = this.cpuPitcher;
            const fatigue = this.cpuFatigue;
            kmh = this.pitchProfile(type, p, fatigue).kmh;
            const fast = 128 + p.velocity * 0.28 - fatigue * 8;
            duration *= (128 + 80 * 0.28) / fast;
            isStrike = Math.random() < d.strikeRate + (p.control - 75) * 0.004 - fatigue * 0.08;
            this.cpuPitchCount++;
        }
        let pitchType = type;
        let pitchDuration = duration;

        if (this.mode === 'practice') {
            // 練習：ほとんどストライク
            isStrike = Math.random() < 0.85;
        } else if (this.mode === 'homerun') {
            // ホームランコンテスト：選んだ球速のまっすぐ（毎回ストライク）
            // 届くまでの時間は球速だけで決まる（難易度の設定には左右されない）
            const sp = this.HR_SPEEDS[this.hrSpeed] || this.HR_SPEEDS.slow;
            isStrike = true;
            pitchType = 'fastball';
            kmh = Math.round(sp.kmh[0] + Math.random() * (sp.kmh[1] - sp.kmh[0]));
            pitchDuration = 990 * Math.pow(120 / kmh, 1.5);
        }

        const durationUsed = pitchDuration;
        this.currentPitch = { type: pitchType, duration: durationUsed, isStrike, kmh, start: performance.now(), swung: false };

        // 球をマウンドからホームへ
        const start = GameEngine.basePositions.mound;
        const home = GameEngine.basePositions.home;
        const offsetX = isStrike ? (Math.random() - 0.5) * 0.03 : (Math.random() < 0.5 ? -1 : 1) * (0.04 + Math.random() * 0.03);
        GameEngine.throwPitch(start, { x: home.x + offsetX, y: home.y }, durationUsed);

        this.runTimingBar();

        // 見逃した場合の判定（ボールがホームを通過した少し後）
        this.later(() => this.judgeTakenPitch(), durationUsed + 250);
    },

    // タイミングバーのインジケーターを動かす
    runTimingBar() {
        const indicator = document.getElementById('timing-indicator');
        if (!indicator) return;
        const step = () => {
            if (this.state !== 'pitching' || !this.currentPitch) return;
            const progress = (performance.now() - this.currentPitch.start) / this.currentPitch.duration;
            // progress 1.0（ホーム到達）がバーの中央（50%）に来るよう配置
            const left = Math.max(0, Math.min(100, progress * 50));
            indicator.style.left = left + '%';
            this.timingRaf = requestAnimationFrame(step);
        };
        step();
    },

    // 見逃し判定
    judgeTakenPitch() {
        if (this.state !== 'pitching' || this.currentPitch.swung) return;
        GameEngine.ball.visible = false;
        if (this.mode !== 'season') {
            this.showResult(this.currentPitch.isStrike ? '見逃し（ストライク）' : '見逃し（ボール）');
            this.nextPracticePitch(1300);
            return;
        }
        this.callPitch(this.currentPitch.isStrike);
    },

    nextPitch() {
        this.state = 'result';
        this.updateUI();
        this.later(() => (this.isTop ? this.readyToPitch() : this.startPitching()), 1300);
    },

    // スイング
    handleSwing() {
        if (this.isTop || this.state !== 'pitching' || this.currentPitch.swung) return;
        this.currentPitch.swung = true;

        // 0 = 投球直後, 1 = ホーム到達。1に近いほどジャストミート
        const progress = (performance.now() - this.currentPitch.start) / this.currentPitch.duration;
        let window = this.diff.window;
        if (this.mode === 'season' && this.cpuPitcher) {
            // 変化球の切れがいい投手・得意球は芯でとらえにくい。疲れてくると打ちやすい
            const p = this.cpuPitcher, t = this.currentPitch.type;
            if (t !== 'fastball') window *= 1 - (p.movement - 75) * 0.006;
            if (t === p.best) window *= 0.92;
            window *= 1 + this.cpuFatigue * 0.3;
        }
        if (this.pinchHitter) window *= this.pinchHitter.window;
        const gap = Math.abs(progress - 1) / window;

        let quality;
        if (gap < 0.08) quality = 1.5;       // ジャスト
        else if (gap < 0.16) quality = 1.2;  // まずまず
        else if (gap < 0.26) quality = 0.8;  // 当てただけ
        else quality = 0;                    // 空振り

        // ボール球は芯でとらえにくい
        if (!this.currentPitch.isStrike && quality > 0) {
            quality = Math.random() < 0.4 ? 0 : Math.max(0.8, quality - 0.3);
        }

        this.swingQuality = quality;
        GameEngine.animations.batter.swinging = true;
        GameEngine.animations.batter.frame = 0;

        if (this.mode !== 'season') {
            const ms = Math.round((progress - 1) * this.currentPitch.duration);
            this.modeStats.lastTiming = quality === 1.5 && this.currentPitch.isStrike
                ? 'ジャスト'
                : ms < 0 ? `${-ms}ms 早い` : `${ms}ms 遅い`;
            this.modeStats.swings++;
            if (this.modeStats.lastTiming === 'ジャスト') this.modeStats.just++;
            if (quality === 0) {
                this.later(() => { GameEngine.ball.visible = false; }, 300);
                AudioSystem.strike();
                this.practiceResult(null);
            } else {
                AudioSystem.batHit();
                this.practiceResult(this.simulateContact(quality, this.playerTeam, this.mode === 'homerun' ? 2.5 : 1));
            }
            return;
        }

        if (quality === 0) {
            this.strikes++;
            AudioSystem.strike();
            this.later(() => { GameEngine.ball.visible = false; }, 300);
            if (this.strikes >= 3) {
                if (this.tryDroppedThird()) return;
                AudioSystem.strikeout(); this.crowdReact('strikeout');
                this.announceStrikeout('swing');
                this.endPlateAppearance('空振り三振！', { out: true });
            } else {
                this.showResult('空振り');
                this.nextPitch();
            }
            return;
        }

        AudioSystem.batHit();
        const result = this.simulateContact(quality, this.batterTeam);
        this.processHitResult(result);
    },

    // 打球の結果を決める
    simulateContact(quality, team = this.playerTeam, hrBoost = 1) {
        const directions = [-35, -18, 0, 18, 35];
        const direction = directions[Math.floor(Math.random() * directions.length)];
        const power = team.stats.batting.power;
        const contact = team.stats.batting.contact;

        // ホームランコンテストはファウルもアウトになるので少なめにする
        const contest = hrBoost > 1;
        const foulRate = (quality >= 1.5 ? 0.12 : quality >= 1.2 ? 0.25 : 0.4) * (contest ? 0.5 : 1);
        if (Math.random() < foulRate) {
            return { type: 'foul', direction };
        }

        // 当たりの質ごとの出現率（残りはアウト）
        const table = quality >= 1.5
            ? { hr: 0.22, triple: 0.04, double: 0.18, single: 0.28 }
            : quality >= 1.2
                ? { hr: 0.08, triple: 0.02, double: 0.12, single: 0.3 }
                : { hr: 0.01, triple: 0, double: 0.04, single: 0.2 };

        if (contest) {
            // ホームランコンテスト用（打ちごろの球なので芯に当たれば高い確率で入る）
            table.hr = Math.min(0.85, (quality >= 1.5 ? 0.65 : quality >= 1.2 ? 0.35 : 0.08) * (power / 75));
        } else {
            table.hr *= power / 75;
        }
        table.single *= contact / 75;

        let r = Math.random();
        for (const type of ['hr', 'triple', 'double', 'single']) {
            if (r < table[type]) return { type, direction, quality };
            r -= table[type];
        }
        return { type: Math.random() < 0.5 ? 'groundout' : 'flyout', direction, quality };
    },

    // 打撃結果の処理（プレイヤー攻撃時）
    processHitResult(result) {
        this.state = 'result';
        GameEngine.hitBall(result.direction, result.type);
        this.moveFieldersForBall(result);

        const side = this.battingSide;
        if ((result.type === 'single' || result.type === 'double') && this.tryFinePlay(result.type)) {
            AudioSystem.out(); this.crowdReact('out');
            this.endPlateAppearance(side === 'home' ? 'ファインプレーに阻まれた…' : 'ファインプレー！ アウト', { out: true });
            return;
        }
        switch (result.type) {
            case 'foul':
                if (this.strikes < 2) this.strikes++;
                this.showResult('ファウル');
                this.nextPitch();
                return;
            case 'hr': {
                const starts = ['third', 'second', 'first'].filter(b => this.runners[b]).concat('home');
                AudioSystem.homeRun(); this.crowdReact('hr'); this.celebrateHomeRun(starts.length);
                this.hits[side]++;
                const runs = starts.length;
                const glow = this.homeRunAfterglow(runs === 4 ? (this.grandFinale ? (this.hrFlip ? '逆転サヨナラ満塁ホームラン！' : 'サヨナラ満塁ホームラン！') : '満塁ホームラン！') : this.grandFinale ? (this.hrFlip ? '逆転サヨナラホームラン！' : 'サヨナラホームラン！') : `${runs}点`, starts);
                this.advanceRunners(side, 4);
                this.announceHomeRun({ runs });
                this.endPlateAppearance(glow ? null : 'ホームラン！', { afterglow: glow });
                return;
            }
            case 'triple':
                this.hits[side]++;
                this.crowdReact('hit');
                this.announceHit('triple', this.advanceRunners(side, 3), result.direction);
                this.endPlateAppearance('三塁打！', {});
                return;
            case 'double':
                this.hits[side]++;
                this.crowdReact('hit');
                this.hitWithRunners('double', result.direction, '二塁打！');
                return;
            case 'single':
                this.hits[side]++;
                this.crowdReact('hit');
                this.hitWithRunners('single', result.direction, 'ヒット！');
                return;
            case 'groundout':
                if (this.tryError(0.05, 'ground', result.direction)) return;
                if (this.tryInfieldHit()) return;
                if (this.tryRundown(0.25)) return;
                if (this.tryDoublePlay(0.45, result.direction)) return;
                if (this.tryAdvanceOnOut(result.direction)) return;
                AudioSystem.out(); this.crowdReact('out');
                this.endPlateAppearance('内野ゴロ アウト', { out: true });
                return;
            default:
                if (result.type === 'flyout' && this.tryError(0.03, 'fly', result.direction)) return;
                if (result.type === 'flyout' && this.trySacFly(0.6, result.direction)) return;
                if (result.type === 'flyout' && this.tryTagUp(0.45, result.direction)) return;
                AudioSystem.catchBall(); this.crowdReact('out');
                this.endPlateAppearance('フライ アウト', { out: true });
        }
    },

    // 打席終了。アウト追加、イニング・試合終了の判定、次の打者へ
    // wait: 次の打者へ進むまでの時間（ms）。長い実況を最後まで聞かせたいときに指定する
    endPlateAppearance(message, { out, afterglow, wait }) {
        this.state = 'result';
        this.recordPlateAppearance(message);
        // 代打はこの打席かぎり。ヒットを打ったらひとこと添える
        const ph = this.pinchHitter;
        if (ph) {
            this.pinchHitter = null;
            if (this.hits.home > ph.hitsBefore && this.settings.commentary) Commentary.pinchHitSuccess({ name: ph.name });
        }
        // 相手の代打もこの打席かぎり。打たれたか、打ち取ったかをひとこと
        const cph = this.cpuPinch;
        if (cph) {
            this.cpuPinch = null;
            if (this.settings.commentary) {
                if (this.hits.away > cph.hitsBefore) Commentary.cpuPinchResult({ name: cph.name, hit: true });
                else if (out) Commentary.cpuPinchResult({ name: cph.name, hit: false });
            }
        }
        if (out) this.outs++;
        this.resetCount();
        this.checkNoHitBroken();
        if (message) this.showResult(message);
        this.updateUI();

        if (this.checkWalkOff(this.grandFinale ? Math.max(this.grandFinale, this.AFTERGLOW_MS + 300) : afterglow ? this.AFTERGLOW_MS + 300 : 3500)) return;

        const delay = wait || (this.isTop ? 1300 : 2000);
        (afterglow ? (fn) => this.afterAfterglow(fn) : (fn) => this.later(fn, delay))(() => {
            if (this.outs >= 3) {
                this.endHalfInning();
            } else if (this.isTop && this.settings.pitchMode === 'manual') {
                this.readyToPitch();
            } else if (this.isTop) {
                this.cpuAtBat();
            } else {
                this.startPitching();
            }
        });
    },

    // 野手を打球方向へ動かす
    moveFieldersForBall(result) {
        const angle = (result.direction / 90) * (Math.PI / 2);
        if (result.type === 'groundout' || result.type === 'single') {
            if (result.direction < -10) {
                GameEngine.moveFielderTo('3B', 0.3, 0.5);
                GameEngine.moveFielderTo('SS', 0.36, 0.45);
            } else if (result.direction > 10) {
                GameEngine.moveFielderTo('1B', 0.7, 0.5);
                GameEngine.moveFielderTo('2B', 0.64, 0.45);
            } else {
                GameEngine.moveFielderTo('SS', 0.46, 0.36);
                GameEngine.moveFielderTo('2B', 0.54, 0.36);
            }
        } else if (result.type !== 'foul') {
            const targetX = 0.5 + Math.sin(angle) * 0.4;
            const targetY = 0.25 - Math.cos(angle) * 0.05;
            const fielder = result.direction < -10 ? 'LF' : result.direction > 10 ? 'RF' : 'CF';
            GameEngine.moveFielderTo(fielder, targetX, targetY);
        }
    },

    // 打者走者を含め、全員を bases 個ずつ進める（安打・本塁打）
    advanceRunners(side, bases) {
        const order = ['first', 'second', 'third'];
        const next = { first: null, second: null, third: null };
        let runs = 0;

        // 既存の走者（先の塁から順に処理）
        for (let i = 2; i >= 0; i--) {
            const base = order[i];
            if (!this.runners[base]) continue;
            const to = i + 1 + bases;
            if (to >= 4) runs++;
            else next[order[to - 1]] = this.runners[base];
        }

        // 打者走者
        if (bases >= 4) runs++;
        else next[order[bases - 1]] = this.newRunner();

        this.runners = next;
        this.addRuns(side, runs);
        return runs;
    },

    // シングル・ツーベースの進塁と結果表示。
    // シングルの二塁走者、ツーベースの一塁走者は（試合モードで）40%でホームを狙い、そのうち30%はタッチアウト
    // ホームを狙わなかったシングルでは、打者が5%で二塁を狙ってタッチアウトになる（走塁死）
    hitWithRunners(type, direction, label) {
        const side = this.battingSide;
        const from = type === 'single' ? 'second' : 'first';
        const hadRunner = !!this.runners[from];
        // 走塁死の場面を伝えるため、ヒット前の点差を覚えておく（打っているチームから見た点差）
        const before = side === 'home' ? this.score.home - this.score.away : this.score.away - this.score.home;
        const runs = this.advanceRunners(side, type === 'single' ? 1 : 2);
        const alreadyWon = side === 'home' && this.inning >= this.settings.innings && this.score.home > this.score.away;
        let extra = null;
        // 俊足のランナーはホームを狙いやすく、刺されにくい
        const fast = this.runnerSpeed(this.runners.third) >= 80;
        if (this.mode === 'season' && hadRunner && this.runners.third && !alreadyWon && Math.random() < (fast ? 0.6 : 0.4)) {
            extra = Math.random() < (fast ? 0.15 : 0.3) ? 'out' : 'safe';
        }
        this.announceHit(type, runs, direction); // ヒットの実況はホーム突入の結果を足す前に
        if (extra) {
            this.runners.third = null;
            if (extra === 'out') this.outs++;
            else this.addRuns(side, 1);
        }
        // 打者走者の二塁憤死（シングルで、二塁が空いていて、ホーム突入がなかったとき）
        let stretch = false;
        if (this.mode === 'season' && type === 'single' && !extra && !alreadyWon && !this.runners.second && this.runners.first && Math.random() < 0.05) {
            stretch = true;
            this.runners.first = null;
            this.outs++;
        }
        const out = extra === 'out' || stretch;
        if ((extra || stretch) && this.settings.commentary) {
            const last = this.inning >= this.settings.innings;
            const walkOff = extra === 'safe' && side === 'home' && last && this.score.home > this.score.away;
            const threeOuts = this.outs >= 3;
            const lead = side === 'home' ? this.score.home - this.score.away : this.score.away - this.score.home;
            // このアウトで試合が終わる：裏の攻撃でリードされたまま / 表の攻撃で後攻がリード
            const gameOver = out && threeOuts && last && lead < 0;
            const opts = {
                ours: side === 'home', out, from, walkOff, threeOuts, gameOver, outs: this.outs,
                // ホームでアウトになった走者が、同点・勝ち越しの走者だったか
                tying: extra === 'out' && lead === -1, goAhead: extra === 'out' && lead === 0,
                close: last && Math.abs(lead) <= 2, runs, before
            };
            if (stretch) Commentary.stretchOut(opts);
            else Commentary.runnerHome(opts);
        }
        if (out) { AudioSystem.out(); }
        this.endPlateAppearance(extra === 'out' ? `${label}（走者はホームでアウト）` : stretch ? `${label}（打者は二塁を狙ってアウト）` : label, {});
    },

    // 押し出し式の進塁（四球）
    forceAdvance(side) {
        let runs = 0;
        if (this.runners.first) {
            if (this.runners.second) {
                if (this.runners.third) runs++;
                this.runners.third = this.runners.second;
            }
            this.runners.second = this.runners.first;
        }
        this.runners.first = this.newRunner();
        this.addRuns(side, runs);
        return runs;
    },

    addRuns(side, runs) {
        if (runs <= 0) return;
        if (side === 'home' && this.score.home < this.score.away) this.behindThisPlay = true;
        if (side === 'home') this.cpuRunsAllowed = (this.cpuRunsAllowed || 0) + runs;
        else this.runsAllowed = (this.runsAllowed || 0) + runs;
        // 点を取られたのは、守っている側のいまの投手
        const st = this.pitcherStat(side === 'home' ? 'away' : 'home');
        if (st) st.r += runs;
        this.score[side] += runs;
        this.maxDeficit = Math.max(this.maxDeficit || 0, this.score.away - this.score.home);
        // リードが入れ替わったら、勝ち投手・負け投手の候補を決め直す
        const lead = this.score.home > this.score.away ? 'home' : this.score.away > this.score.home ? 'away' : null;
        if (lead && lead !== this.leadSide && this.pstats) {
            const other = lead === 'home' ? 'away' : 'home';
            this.decision = { win: { side: lead, id: this.pitcherOf(lead).id }, loss: { side: other, id: this.pitcherOf(other).id } };
        }
        this.leadSide = lead;
        AudioSystem.score();
    },

    // サヨナラ判定（最終回以降の裏に勝ち越したら即終了）
    checkWalkOff(delay = 3500) {
        const flip = this.behindThisPlay;
        this.behindThisPlay = false;
        const finale = this.grandFinale;
        this.grandFinale = false;
        if (!this.isTop && this.inning >= this.settings.innings && this.score.home > this.score.away) {
            this.walkOffFlip = flip;
            this.state = 'over';
            // ホームラン以外の逆転サヨナラでも花火を上げる（ホームランならもう上がっている）
            if (flip && !finale && this.mode === 'season') {
                delay = Math.max(delay, GameEngine.launchComebackFireworks() + 2700);
            }
            this.later(() => this.endGame(true), delay); // 花火を見せてから結果画面へ
            return true;
        }
        return false;
    },

    // ===== 投球モード（守備時に自分で投げる） =====

    // 投球の準備（球種とコースの選択待ち）
    readyToPitch() {
        if (this.state === 'over') return;
        if (this.tryCpuPinch(() => this.readyToPitch())) return;
        if (this.tryCpuSteal(() => this.readyToPitch())) return;
        if (this.tryCpuBunt()) return;
        this.announceNoHitWatch();
        this.introduceBatter();
        this.state = 'aiming';
        GameEngine.resetFielders();
        this.updateUI();
        this.updatePickoffButton();
        const hint = document.querySelector('#pitching-controls .control-hint');
        if (hint) hint.textContent = `${this.getPitchName(this.pitchType)}：コースをタップして投球`;
    },

    // 疲れ（投球数がスタミナを超えると制球と球威が落ちる）
    get fatigue() {
        return Math.max(0, (this.pitchCount - this.pit.endurance) / 60);
    },

    // 相手投手の疲れ
    get cpuFatigue() {
        if (!this.cpuPitcher) return 0;
        return Math.max(0, (this.cpuPitchCount - this.cpuPitcher.endurance) / 60);
    },

    // いま投げている投手の能力（投手陣がなければチームの値）
    get pit() {
        return this.pitcher || this.playerTeam.stats.pitching;
    },

    // 球種ごとの性質
    pitchProfile(type, p = this.pit, fatigue = this.fatigue) {
        const base = {
            fastball: { kmh: 128 + p.velocity * 0.28, breakX: 0,     error: 1.0, fool: 0 },
            curve:    { kmh: 100 + p.velocity * 0.2,  breakX: -0.05, error: 1.3, fool: 0.12 },
            slider:   { kmh: 112 + p.velocity * 0.24, breakX: 0.04,  error: 1.15, fool: 0.1 },
            changeup: { kmh: 108 + p.velocity * 0.22, breakX: 0.015, error: 1.1, fool: 0.08 },
            sinker:   { kmh: 118 + p.velocity * 0.25, breakX: -0.03, error: 1.1, fool: 0.09 },
            forkball: { kmh: 110 + p.velocity * 0.24, breakX: 0,     error: 1.25, fool: 0.15 }
        }[type] || { kmh: 140, breakX: 0, error: 1, fool: 0 };
        // 得意球は打ちにくい
        const fool = base.fool + (p.best === type ? 0.05 : 0);
        return { ...base, fool, kmh: Math.round(base.kmh - fatigue * 8 + (Math.random() * 4 - 2)) };
    },

    // 投球（x, y: -2〜2 のコース。|x|,|y| ≦ 1 のマスがストライクゾーン）
    userPitch(aimX, aimY) {
        if (!this.isTop || this.state !== 'aiming') return;
        this.state = 'userpitch';
        this.updatePickoffButton();
        if (this.tryBalk()) return;

        const type = this.pitchType;
        const prof = this.pitchProfile(type);
        const control = this.pit.control;

        // 制球のブレ（コントロールが低い・疲れているほど大きい）
        const sigma = (0.22 + (85 - control) * 0.012 + this.fatigue * 0.5) * prof.error;
        const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.4;
        const x = aimX + gauss() * sigma;
        const y = aimY + gauss() * sigma;
        const isStrike = Math.abs(x) <= 1.5 && Math.abs(y) <= 1.5;

        this.pitchCount++;
        if (this.fatigue > 0 && !this.tiredSaid && this.pitcher) {
            this.tiredSaid = true;
            if (this.settings.commentary) Commentary.pitcherTired({ name: this.pitcher.name, count: this.pitchCount });
        }
        this.recentPitches.push(type);
        if (this.recentPitches.length > 3) this.recentPitches.shift();

        const duration = 900 * 145 / prof.kmh;
        this.currentPitch = { type, duration, isStrike, kmh: prof.kmh, x, y, fool: prof.fool, start: performance.now() };

        // 実際に行ったコースを表示
        this.showPitchMarker(x, y);

        GameEngine.animations.pitcher.windup = true;
        GameEngine.animations.pitcher.frame = 0;
        const from = GameEngine.basePositions.mound;
        const home = GameEngine.basePositions.home;
        this.later(() => {
            this.currentPitch.start = performance.now();
            GameEngine.throwPitch(from, { x: home.x + x * 0.018, y: home.y }, duration, prof.breakX);
            this.later(() => this.cpuBatterReacts(), duration);
        }, 500);
        this.updateUI();
    },

    showPitchMarker(x, y) {
        const marker = document.getElementById('pitch-marker');
        if (!marker) return;
        // 5×5 マスの中心が 10%,30%,50%,70%,90%
        const toPct = (v) => Math.max(0, Math.min(100, 50 + v * 20));
        marker.style.left = toPct(x) + '%';
        marker.style.top = toPct(y) + '%';
        marker.classList.remove('hidden');
    },

    // CPU打者の反応（振るか、当たるか）
    cpuBatterReacts() {
        if (this.state !== 'userpitch') return;
        const pitch = this.currentPitch;
        const bat = this.cpuBatterTeam.stats.batting;
        const pit = this.pit;
        const edge = Math.max(Math.abs(pitch.x), Math.abs(pitch.y)); // 0 = ど真ん中

        // 振る確率
        let swing;
        if (pitch.isStrike) {
            swing = edge < 0.75 ? 0.78 : 0.6;
            if (this.balls === 3) swing -= 0.15;
        } else {
            swing = edge < 2.1 ? 0.3 + pitch.fool : 0.08;
            swing *= 1 - (bat.discipline - 70) / 60;
        }
        if (this.strikes === 2) swing += pitch.isStrike ? 0.2 : 0.15;

        if (Math.random() >= swing) {
            // 見逃し
            GameEngine.ball.visible = false;
            this.callPitch(pitch.isStrike);
            return;
        }

        GameEngine.animations.batter.swinging = true;
        GameEngine.animations.batter.frame = 0;

        // 当たる確率
        let hit = pitch.isStrike ? (edge < 0.75 ? 0.92 : 0.8) : 0.55;
        hit *= bat.contact / 75;
        hit *= this.diff.cpuPower;
        hit -= pitch.fool;
        hit -= pitch.type === 'fastball' ? (pit.velocity - 70) * 0.008 : (pit.movement - 70) * 0.008;
        // 同じ球種が続くと狙われる
        const same = this.recentPitches.filter(t => t === pitch.type).length;
        if (same >= 3) hit += 0.12;
        hit += this.fatigue * 0.15;

        if (Math.random() >= hit) {
            this.later(() => { GameEngine.ball.visible = false; }, 250);
            this.strikes++;
            AudioSystem.strike();
            if (this.strikes >= 3) {
                if (this.tryDroppedThird()) return;
                AudioSystem.strikeout(); this.crowdReact('strikeout');
                this.announceStrikeout('swing');
                this.endPlateAppearance('空振り三振！', { out: true });
            } else {
                this.showResult(`空振り（${pitch.kmh}km/h）`);
                this.nextPitch();
            }
            return;
        }

        // 当たりの質（真ん中ほど強い打球）
        const r = Math.random();
        const great = (edge < 0.75 && pitch.isStrike ? 0.3 : 0.12) * this.diff.cpuPower + (same >= 3 ? 0.1 : 0);
        const quality = r < great ? 1.5 : r < great + 0.35 ? 1.2 : 0.8;

        AudioSystem.batHit();
        this.processHitResult(this.simulateContact(quality, this.cpuBatterTeam));
    },

    // ストライク/ボールの判定（見逃し時）
    callPitch(isStrike) {
        const kmh = this.currentPitch.kmh;
        if (isStrike) {
            this.strikes++;
            AudioSystem.strike();
            if (this.strikes >= 3) {
                AudioSystem.strikeout(); this.crowdReact('strikeout');
                this.announceStrikeout('look');
                this.endPlateAppearance('見逃し三振！', { out: true });
            } else {
                this.showResult(`ストライク（${kmh}km/h）`);
                this.nextPitch();
            }
        } else {
            if (this.tryHitByPitch()) return;
            this.balls++;
            AudioSystem.ball();
            if (this.balls >= 4) {
                const pushed = this.forceAdvance(this.battingSide);
                this.announceWalk(pushed);
                this.endPlateAppearance(pushed ? '押し出しフォアボール！' : 'フォアボール', {});
            } else {
                if (this.tryWildPitch()) return;
                this.showResult(`ボール（${kmh}km/h）`);
                this.nextPitch();
            }
        }
    },

    // あなたのチームのホームランで花火を打ち上げる
    // runs: このホームランで入る点。サヨナラなら花火を増やし、サヨナラ満塁ならさらに増やす
    celebrateHomeRun(runs = 1) {
        this.grandFinale = false;
        if (this.battingSide !== 'home') return;
        const walkOff = this.mode === 'season' && !this.isTop
            && this.inning >= this.settings.innings && this.score.home + runs > this.score.away;
        if (!walkOff) { GameEngine.launchFireworks(5); return; }
        // 逆転サヨナラ（打つ前はリードされていた）か
        this.hrFlip = this.score.home < this.score.away;
        // 花火が打ち上げ終わってから、火花が消えるまで待って結果画面へ
        // 満塁は23発、逆転サヨナラは18発、それ以外のサヨナラは13発
        const ms = runs === 4 ? GameEngine.launchGrandFinale()
            : this.hrFlip ? GameEngine.launchComebackFireworks()
            : GameEngine.launchWalkOffFireworks();
        this.grandFinale = ms + 2700;
    },

    // ===== ホームランの余韻 =====
    AFTERGLOW_MS: 5200,

    // あなたのホームランなら打球をスローにし、ダイヤモンドを一周して大きく表示する。
    // starts は走り出す塁（打者は 'home'）。余韻を見せたら true
    homeRunAfterglow(sub, starts = ['home']) {
        if (this.battingSide !== 'home') return false;
        GameEngine.slowBall();
        const team = this.playerTeam;
        GameEngine.startTrot(starts, team ? team.color : '#fd5a1d');
        this.showHrBanner(sub);
        // 歓声のあとに拍手を長めに続ける
        if (this.settings.crowd && this.mode !== 'practice') {
            this.later(() => AudioSystem.applause(90, 3.2, 0.1), 1800);
        }
        return true;
    },

    // 塁に出る打者のランナー（名前と足の速さ）。代打は普通の足
    newRunner() {
        const b = this.mode === 'season' ? this.currentBatter : null;
        if (!b) return { name: '', speed: 60 };
        const ph = this.battingSide === 'home' ? this.pinchHitter : this.cpuPinch;
        return ph ? { name: ph.name, speed: 60 } : { name: b.name, speed: b.speed };
    },

    // ランナーの足の速さ（わからなければ普通）
    runnerSpeed(r) {
        return r && typeof r.speed === 'number' ? r.speed : 60;
    },

    // 俊足の打者の内野安打（ゴロのはずが一塁セーフ）。起きたら true
    // chance は足の速さ80で0、90で0.25 くらい
    tryInfieldHit(scale = 1) {
        if (this.mode !== 'season') return false;
        const ph = this.battingSide === 'home' ? this.pinchHitter : this.cpuPinch;
        const b = this.currentBatter;
        if (!b || ph || b.speed < 80) return false;
        if (Math.random() >= (0.08 + (b.speed - 80) * 0.015) * scale) return false;
        const side = this.battingSide;
        const ours = side === 'home';
        const runs = this.forceAdvance(side);
        this.hits[side]++;
        this.crowdReact('hit');
        if (this.settings.commentary) {
            Commentary.infieldHit({ ours, name: b.name, runs, h: b.h + 1, bases: ['first', 'second', 'third'].filter(k => this.runners[k]) });
        }
        this.endPlateAppearance(ours ? '内野安打！' : `${this.cpuBatterTag}：内野安打`, {});
        return true;
    },

    // 実況で呼ぶ、いまの打者（試合のときだけ）。h / hr / ab はこの打席の前までの成績
    batterInfo() {
        if (this.mode !== 'season') return null;
        const b = this.currentBatter;
        if (!b) return null;
        const ph = this.battingSide === 'home' ? this.pinchHitter : this.cpuPinch;
        return ph
            ? { name: ph.name, slot: b.slot, pinch: true, h: 0, hr: 0, ab: 0 }
            : { name: b.name, slot: b.slot, pinch: false, h: b.h, hr: b.hr, ab: b.ab,
                // シーズン戦なら、この試合の前までのシーズン本塁打
                seasonHr: this.leagueMode && League.active ? ((League.playerSeason((this.battingSide === 'home' ? this.playerTeam : this.cpuTeam).id, b.id) || {}).hr || 0) : null };
    },

    // ホームランの実況（あなたのチームは盛り上がり、相手チームは落ち着いた声）
    announceHomeRun({ runs = 1, distance = 0, count = 0, just = false }) {
        if (!this.settings.commentary) return;
        const season = this.mode === 'season';
        const swing = season ? this.scoreSwing(runs) : null;
        const batter = this.batterInfo();
        if (this.battingSide !== 'home') {
            Commentary.homeRun({ cpu: true, runs, swing, batter });
            return;
        }
        const walkOff = season && !this.isTop
            && this.inning >= this.settings.innings && this.score.home > this.score.away;
        Commentary.homeRun({ runs, distance, count, walkOff, just, swing, inning: this.inning, extra: season && this.inning > this.settings.innings, batter });
    },

    // ヒットの実況。type: single/double/triple、runs: 入った点、direction: 打球方向（度）
    announceHit(type, runs = 0, direction = null) {
        if (!this.settings.commentary) return;
        const batter = this.batterInfo();
        if (this.battingSide !== 'home') {
            Commentary.hit({ type, runs, cpu: true, batter });
            return;
        }
        const walkOff = this.mode === 'season' && !this.isTop
            && this.inning >= this.settings.innings && this.score.home > this.score.away;
        Commentary.hit({ type, runs, direction, walkOff: walkOff && runs > 0, batter });
    },

    // 三振の実況。kind: swing（空振り）/ look（見逃し）/ bunt（スリーバント失敗）/ auto（おまかせ守備）
    // アウトを数える前に呼ぶ
    announceStrikeout(kind) {
        if (!this.settings.commentary) return;
        const pitch = kind === 'auto' ? null : this.currentPitch;
        Commentary.strikeout({
            kind,
            ours: this.battingSide !== 'home', // あなたの投手が奪った三振
            kmh: pitch ? pitch.kmh : 0,
            pitchName: pitch && pitch.type ? this.getPitchName(pitch.type) : '',
            threeOuts: this.outs + 1 >= 3,
            batter: this.batterInfo()
        });
    },

    // フォアボールの実況（走者を進めたあと、カウントを戻す前に呼ぶ）。runs は押し出しの点
    // 死球（デッドボール）。ボール球が打者に当たる。起きたら true
    // 自分で投げるときは大きく内に外れた球ほど当たりやすい。それ以外はボール球の一部
    tryHitByPitch() {
        if (this.mode !== 'season') return false;
        const pitch = this.currentPitch || {};
        const chance = typeof pitch.x === 'number'
            ? (Math.abs(pitch.x) >= 2.4 ? 0.45 : 0)
            : 0.03;
        if (Math.random() >= chance) return false;
        this.hitByPitch();
        return true;
    },

    // 死球で打者を一塁へ（走者は押し出しと同じく進む）
    hitByPitch(prefix = '') {
        const side = this.battingSide;
        const kmh = (!prefix && this.currentPitch && this.currentPitch.kmh) || 140;
        AudioSystem.catchBall();
        if (this.settings.crowd) AudioSystem.groan(0.4);
        const runs = this.forceAdvance(side);
        if (this.settings.commentary) {
            const ours = side === 'home';
            Commentary.hitByPitch({
                ours, runs, kmh,
                walkOff: ours && runs > 0 && !this.isTop && this.inning >= this.settings.innings && this.score.home > this.score.away,
                swing: this.scoreSwing(runs),
                inning: this.inning, extra: this.inning > this.settings.innings,
                loaded: !!(this.runners.first && this.runners.second && this.runners.third)
            });
        }
        const label = runs ? '押し出しデッドボール！' : 'デッドボール';
        this.endPlateAppearance(prefix + label, {});
    },

    // 点が入ったことで試合がどう動いたか（同点 'tie'／勝ち越し 'ahead'／逆転 'flip'／null）
    scoreSwing(runs) {
        if (runs <= 0) return null;
        const bat = this.battingSide, other = bat === 'home' ? 'away' : 'home';
        const lead = this.score[bat] - this.score[other], before = lead - runs;
        if (before < 0 && lead === 0) return 'tie';
        if (before < 0 && lead > 0) return 'flip';
        if (before === 0 && lead > 0) return 'ahead';
        return null;
    },

    announceWalk(runs = 0) {
        if (!this.settings.commentary) return;
        const ours = this.battingSide === 'home'; // あなたのチームが選んだフォアボール
        const walkOff = ours && runs > 0 && this.mode === 'season' && !this.isTop
            && this.inning >= this.settings.innings && this.score.home > this.score.away;
        // 押し出しで点が動いたときの状況（同点・勝ち越し・逆転）と、この回の押し出しの数
        if (runs > 0) this.pushWalks = (this.pushWalks || 0) + 1;
        const swing = this.scoreSwing(runs);
        Commentary.walk({
            ours, runs, walkOff, swing, pushCount: runs > 0 ? this.pushWalks : 0,
            inning: this.inning, extra: this.inning > this.settings.innings,
            fullCount: this.strikes === 2,
            loaded: !!(this.runners.first && this.runners.second && this.runners.third)
        });
    },

    // バントの実況。kind: foul / safety（セーフティ成功）/ sacrifice（送りバント）/ out（走者なしでアウト）
    // アウトを数える前に呼ぶ
    // moved: 送りバントで進んだ走者の元の塁（'first' / 'second'）
    announceBunt(kind, runs = 0, moved = []) {
        if (!this.settings.commentary) return;
        const walkOff = runs > 0 && this.inning >= this.settings.innings && this.score.home > this.score.away;
        const diff = this.score.home - this.score.away;
        Commentary.bunt({
            kind, runs, walkOff, threeOuts: kind !== 'foul' && kind !== 'safety' && this.outs + 1 >= 3,
            moved, outs: this.outs + 1, bases: ['first', 'second', 'third'].filter(b => this.runners[b]),
            late: this.inning >= this.settings.innings - 1 && Math.abs(diff) <= 1, diff
        });
    },

    showHrBanner(sub) {
        const banner = document.getElementById('hr-banner');
        if (!banner) return;
        const subEl = banner.querySelector('.hr-banner-sub');
        if (subEl) subEl.textContent = sub || '';
        banner.classList.remove('hidden', 'leaving');
        // 同じ演出を続けて見せるためアニメーションをやり直す
        void banner.offsetWidth;
        banner.classList.add('show');
    },

    hideHrBanner() {
        const banner = document.getElementById('hr-banner');
        if (banner) banner.classList.remove('show');
        if (banner) banner.classList.add('hidden');
        const champ = document.getElementById('champion-banner');
        if (champ) champ.classList.remove('show');
        if (champ) champ.classList.add('hidden');
        const container = document.getElementById('game-container');
        if (container) container.classList.remove('champion');
    },

    // 余韻のあとに次へ進む（画面をタップすると早送り）
    afterAfterglow(fn, ms = this.AFTERGLOW_MS) {
        const run = () => {
            this.afterglow = null;
            this.hideHrBanner();
            GameEngine.clearTrot();
            fn();
        };
        const id = this.later(run, ms);
        this.afterglow = { id, run, since: performance.now() };
    },

    // タップで余韻を飛ばす（打った直後の連打で飛ばないよう少し待つ）
    skipAfterglow() {
        const ag = this.afterglow;
        if (!ag || performance.now() - ag.since < 700) return;
        clearTimeout(ag.id);
        this.timers = this.timers.filter(t => t !== ag.id);
        Commentary.stop();
        GameEngine.ball.visible = false;
        ag.run();
    },

    // ===== 観客の反応 =====

    // kind: hit, hr, strikeout, out。スタンドはあなたのチームの味方
    crowdReact(kind) {
        if (!this.settings.crowd || this.mode === 'practice') return;
        const ours = this.battingSide === 'home';
        if (ours) {
            if (kind === 'hr') AudioSystem.cheer(1);
            else if (kind === 'hit') AudioSystem.cheer(0.5);
            else if (kind === 'strikeout' && this.mode === 'season') AudioSystem.groan(0.5);
        } else {
            if (kind === 'hr') AudioSystem.groan(0.9);
            else if (kind === 'hit') AudioSystem.groan(0.3);
            else if (kind === 'strikeout') AudioSystem.cheer(0.4);
            else if (kind === 'out') AudioSystem.cheer(0.15);
        }
    },

    // ===== 練習モード・ホームランコンテスト =====

    startBattingPractice() {
        this.showSpeedSelect(false);
        this.isTop = false;
        this.outs = 0;
        this.resetCount();
        this.runners = { first: null, second: null, third: null };
        GameEngine.resetFielders();
        this.state = 'idle';
        this.setControls('batting');
        this.updateUI();
        if (this.mode === 'homerun' && this.settings.crowd) AudioSystem.ouenStart();

        if (this.mode === 'homerun') {
            // 先に球速を選んでもらう
            this.state = 'choosing';
            this.showSpeedSelect(true);
            this.updateUI();
            return;
        }
        this.showResult('練習モード スタート');
        this.later(() => this.startPitching(), 1600);
    },

    // 球速選択パネルの表示切り替え
    showSpeedSelect(show) {
        const panel = document.getElementById('speed-select');
        const batting = document.getElementById('batting-controls');
        const running = document.getElementById('running-controls');
        if (panel) panel.classList.toggle('hidden', !show);
        if (batting) batting.classList.toggle('hidden', show);
        if (running) running.classList.toggle('hidden', show);
        document.querySelectorAll('.speed-btn').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.speed === this.settings.hrSpeed);
        });
    },

    // 球速を決めてホームランコンテスト開始
    chooseHrSpeed(speed) {
        if (this.mode !== 'homerun' || this.state !== 'choosing' || !this.HR_SPEEDS[speed]) return;
        this.hrSpeed = speed;
        this.settings.hrSpeed = speed;
        this.saveSettings();
        this.showSpeedSelect(false);
        this.setControls('batting');
        this.state = 'idle';
        this.updateUI();
        this.showResult(`球速「${this.HR_SPEEDS[speed].label}」 ${this.HR_CONTEST_OUTS}アウトまで`);
        this.later(() => this.startPitching(), 1600);
    },

    nextPracticePitch(delay) {
        this.state = 'result';
        this.updateUI();
        this.later(() => this.startPitching(), delay);
    },

    // 打球の飛距離（m）。表示用
    hitDistance(type) {
        const range = {
            hr: [105, 145], triple: [95, 115], double: [80, 105],
            single: [35, 70], flyout: [60, 100]
        }[type];
        return range ? Math.round(range[0] + Math.random() * (range[1] - range[0])) : 0;
    },

    // 練習・ホームランコンテストのスイング結果（result が null なら空振り）
    practiceResult(result) {
        const st = this.modeStats;
        const timing = st.lastTiming === 'ジャスト' ? 'ジャスト！ ' : '';
        this.state = 'result';
        let hrGlow = false;

        if (!result) {
            if (this.mode === 'homerun') st.outs++;
            this.showResult(`空振り（${st.lastTiming}）${this.mode === 'homerun' ? ' → アウト' : ''}`);
        } else {
            GameEngine.hitBall(result.direction, result.type);
            this.moveFieldersForBall(result);
            const names = {
                hr: 'ホームラン', triple: '三塁打', double: '二塁打', single: 'ヒット',
                groundout: 'ゴロ', flyout: 'フライ', foul: 'ファウル'
            };
            const dist = this.hitDistance(result.type);
            if (dist > st.longest) st.longest = dist;

            if (result.type !== 'foul') st.atBats++;
            if (['hr', 'triple', 'double', 'single'].includes(result.type)) st.hits++;
            // 練習ではヒットも実況する（コンテストはホームラン以外アウトなので実況しない）
            if (this.mode === 'practice' && ['triple', 'double', 'single'].includes(result.type)) {
                this.announceHit(result.type, 0, result.direction);
            }
            if (result.type === 'hr') {
                st.hr++;
                AudioSystem.homeRun(); this.crowdReact('hr'); this.celebrateHomeRun();
                const count = this.mode === 'homerun' ? `　${st.hr}本目` : '';
                hrGlow = this.homeRunAfterglow(`${timing}${dist}m${count}`);
                this.announceHomeRun({ distance: dist, count: this.mode === 'homerun' ? st.hr : 0, just: !!timing });
            } else if (this.mode === 'homerun') {
                st.outs++;
            }
            const outNote = this.mode === 'homerun' && result.type !== 'hr' ? ' → アウト' : '';
            if (!hrGlow) this.showResult(`${timing}${names[result.type]}${dist ? ` ${dist}m` : ''}${outNote}`);
        }

        this.updateUI();

        if (this.mode === 'homerun' && st.outs >= this.HR_CONTEST_OUTS) {
            this.state = 'over';
            this.later(() => this.endModeGame(), 1800);
            return;
        }
        if (hrGlow) {
            this.updateUI();
            this.afterAfterglow(() => this.startPitching());
            return;
        }
        this.nextPracticePitch(1700);
    },

    formatAverage(hits, atBats) {
        if (!atBats) return '.000';
        const avg = hits / atBats;
        return avg >= 1 ? '1.000' : '.' + String(Math.round(avg * 1000)).padStart(3, '0');
    },

    // 自己ベストは球速ごとに保存（打ちごろは以前からの記録をそのまま使う）
    hrBestKey(speed = this.hrSpeed) {
        return speed === 'slow' ? 'baseball_hr_best' : `baseball_hr_best_${speed}`;
    },

    getHrBest(speed = this.hrSpeed) {
        const top = this.getRanking(speed)[0];
        return top ? top.hr : 0;
    },

    // ===== ホームランコンテストのランキング（この端末に保存） =====

    RANKING_SIZE: 10,

    loadRankings() {
        let all = {};
        try {
            all = JSON.parse(localStorage.getItem('baseball_hr_ranking') || '{}') || {};
        } catch (e) {
            all = {};
        }
        // ランキング導入前の自己ベストを1件目として引き継ぐ
        for (const speed of Object.keys(this.HR_SPEEDS)) {
            if (!Array.isArray(all[speed])) all[speed] = [];
            let legacy = 0;
            try { legacy = parseInt(localStorage.getItem(this.hrBestKey(speed)) || '0', 10); } catch (e) { /* なし */ }
            if (legacy > 0 && !all[speed].some(r => r.legacy)) {
                if (!all[speed].length || all[speed][0].hr < legacy) {
                    all[speed].push({ hr: legacy, longest: 0, date: null, legacy: true });
                }
            }
            all[speed].sort(this.compareRecords);
            all[speed] = all[speed].slice(0, this.RANKING_SIZE);
        }
        return all;
    },

    // 本数が多い順。同じなら最長飛距離が長い順、さらに同じなら先に出した記録が上
    compareRecords(a, b) {
        return (b.hr - a.hr) || ((b.longest || 0) - (a.longest || 0)) || ((a.date || '') < (b.date || '') ? -1 : 1);
    },

    getRanking(speed = this.hrSpeed) {
        return this.loadRankings()[speed] || [];
    },

    // 記録を追加して、ランキングでの順位（1〜）を返す。圏外なら 0
    addRanking(speed, record) {
        const all = this.loadRankings();
        const list = all[speed];
        list.push(record);
        list.sort(this.compareRecords);
        all[speed] = list.slice(0, this.RANKING_SIZE);
        try {
            localStorage.setItem('baseball_hr_ranking', JSON.stringify(all));
        } catch (e) { /* 保存できなくても続行 */ }
        return all[speed].indexOf(record) + 1;
    },

    formatRecordDate(iso) {
        if (!iso) return '以前の記録';
        const d = new Date(iso);
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    },

    escapeHtml(text) {
        return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    // 名前は前後の空白を除いて10文字まで
    cleanName(text) {
        return Array.from(String(text || '').replace(/\s+/g, ' ').trim()).slice(0, 10).join('');
    },

    // 登録済みの記録（date で特定）に名前を付ける。成功したら true
    setRankingName(speed, date, name) {
        const all = this.loadRankings();
        const rec = (all[speed] || []).find(r => r.date === date);
        if (!rec) return false;
        rec.name = this.cleanName(name);
        try {
            localStorage.setItem('baseball_hr_ranking', JSON.stringify(all));
        } catch (e) { return false; }
        return true;
    },

    // ランキング表の HTML。highlight は強調する順位（1〜）
    rankingTableHtml(speed, limit = this.RANKING_SIZE, highlight = 0) {
        const list = this.getRanking(speed).slice(0, limit);
        if (!list.length) return '<div class="ranking-empty">まだ記録がありません</div>';
        const medals = ['🥇', '🥈', '🥉'];
        const rows = list.map((r, i) => `
            <tr class="${i + 1 === highlight ? 'ranking-new' : ''}">
                <td class="rk-rank">${medals[i] || (i + 1)}</td>
                <td class="rk-name">${r.name ? this.escapeHtml(r.name) : '―'}</td>
                <td class="rk-hr">${r.hr}本</td>
                <td class="rk-long">${r.longest ? r.longest + 'm' : '―'}</td>
                <td class="rk-date">${this.formatRecordDate(r.date)}${i + 1 === highlight ? ' <b>NEW</b>' : ''}</td>
            </tr>`).join('');
        return `<table class="ranking-table">
            <thead><tr><th>順位</th><th>名前</th><th>本数</th><th>最長</th><th>日時</th></tr></thead>
            <tbody>${rows}</tbody></table>`;
    },

    // タイトルから開くランキング画面
    showRankingScreen(speed = this.settings.hrSpeed || 'slow') {
        if (!this.HR_SPEEDS[speed]) speed = 'slow';
        document.querySelectorAll('.ranking-tab').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.speed === speed);
        });
        const body = document.getElementById('ranking-body');
        if (body) body.innerHTML = this.rankingTableHtml(speed);
    },

    // 結果画面の名前入力欄
    bindNameEntry(speed, date, rank) {
        const input = document.getElementById('name-input');
        const btn = document.getElementById('btn-name-save');
        const msg = document.getElementById('name-entry-msg');
        if (!input || !btn) return;
        const save = () => {
            const name = this.cleanName(input.value);
            input.value = name;
            if (!this.setRankingName(speed, date, name)) {
                if (msg) msg.textContent = '保存できませんでした';
                return;
            }
            this.settings.playerName = name;
            this.saveSettings();
            const table = document.getElementById('result-ranking');
            if (table) table.innerHTML = this.rankingTableHtml(speed, 5, rank);
            if (msg) msg.textContent = name ? `「${name}」で登録しました` : '名前を消しました';
            input.blur();
        };
        btn.addEventListener('click', save);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); save(); }
        });
    },

    // 練習を終える（終了ボタン）
    quitMode() {
        if (this.mode === 'season' || this.state === 'over') return;
        this.clearTimers();
        this.state = 'over';
        this.endModeGame();
    },

    // 練習・ホームランコンテストの結果画面
    endModeGame() {
        this.clearTimers();
        this.state = 'over';
        GameEngine.stop();
        AudioSystem.crowdStop();
        this.showScreen('screen-result');

        const st = this.modeStats;
        const title = document.getElementById('result-title');
        const score = document.getElementById('result-score');
        const stats = document.getElementById('result-stats');

        if (this.mode === 'homerun') {
            const best = this.getHrBest();
            const isRecord = st.hr > best;
            // 1本でも打てばランキングに登録（0本は記録しない）
            const lastName = this.cleanName(this.settings.playerName);
            const recordDate = new Date().toISOString();
            const rank = st.hr > 0
                ? this.addRanking(this.hrSpeed, { name: lastName, hr: st.hr, longest: st.longest, just: st.just, swings: st.swings, date: recordDate })
                : 0;
            const speedLabel = this.HR_SPEEDS[this.hrSpeed].label;
            if (title) title.textContent = isRecord ? '自己ベスト更新！' : rank ? `ランキング ${rank}位！` : 'ホームランコンテスト終了';
            if (score) score.textContent = `${st.hr}本`;
            if (stats) {
                stats.innerHTML = `
                    <div class="stat-row"><span>球速: ${speedLabel}</span><span>最長飛距離: ${st.longest}m</span></div>
                    <div class="stat-row"><span>スイング: ${st.swings}</span><span>ジャスト: ${st.just}</span></div>
                    ${rank ? `<div class="name-entry">
                        <input type="text" id="name-input" maxlength="10" placeholder="名前（10文字まで）" value="${this.escapeHtml(lastName)}" autocomplete="off" enterkeyhint="done">
                        <button class="btn" id="btn-name-save">登録</button>
                    </div>
                    <div class="name-entry-msg" id="name-entry-msg"></div>` : ''}
                    <div class="ranking-heading">ランキング（${speedLabel}）</div>
                    <div id="result-ranking">${this.rankingTableHtml(this.hrSpeed, 5, rank)}</div>
                `;
                if (rank) this.bindNameEntry(this.hrSpeed, recordDate, rank);
            }
        } else {
            if (title) title.textContent = '練習終了';
            if (score) score.textContent = `${st.atBats}打数 ${st.hits}安打`;
            const justRate = st.swings ? Math.round(st.just / st.swings * 100) : 0;
            if (stats) {
                stats.innerHTML = `
                    <div class="stat-row"><span>打率: ${this.formatAverage(st.hits, st.atBats)}</span><span>本塁打: ${st.hr}</span></div>
                    <div class="stat-row"><span>ジャスト率: ${justRate}%</span><span>最長飛距離: ${st.longest}m</span></div>
                `;
            }
        }
    },

    // ===== CPUの攻撃（自動進行） =====

    cpuAtBat() {
        if (this.state === 'over') return;
        if (this.tryCpuPinch(() => this.cpuAtBat())) return;
        if (this.tryCpuSteal(() => this.cpuAtBat())) return;
        if (this.tryCpuBunt()) return;
        if (this.tryAutoPitcherChange(() => this.cpuAtBat())) return;
        this.announceNoHitWatch();
        this.state = 'cpu';
        // おまかせの守りでは1打席を約4球として数える
        if (this.mode === 'season') this.pitchCount += 4;

        const bat = this.cpuBatterTeam.stats.batting;
        const k = this.diff.cpuPower;
        const p = {
            walk: 0.08 * (bat.eye / 75),
            hbp: 0.01,
            hr: 0.035 * (bat.power / 75) * k,
            triple: 0.008 * k,
            double: 0.05 * k,
            single: 0.15 * (bat.contact / 75) * k,
            strikeout: 0.2
        };
        // 投げている投手の特徴（先発と比べて）と疲れを反映する
        if (this.staff && this.pitcher) {
            const s0 = this.staff[0], pit = this.pitcher, f = this.fatigue;
            p.strikeout += (pit.velocity + pit.movement - s0.velocity - s0.movement) * 0.002 - f * 0.05;
            p.walk *= 1 - (pit.control - s0.control) * 0.012 + f * 0.3;
            ['hr', 'double', 'single'].forEach(key => { p[key] *= 1 + f * 0.3; });
        }

        const side = 'away';
        let r = Math.random();
        const pick = (key) => { if (r < p[key]) return true; r -= p[key]; return false; };
        const name = this.cpuBatterTag;

        if (pick('walk')) {
            const pushed = this.forceAdvance(side);
            this.announceWalk(pushed);
            this.endPlateAppearance(`${name}：${pushed ? '押し出しフォアボール' : 'フォアボール'}`, {});
        } else if (pick('hbp')) {
            this.hitByPitch(`${name}：`);
        } else if (pick('hr')) {
            this.hits[side]++;
            const hrRuns = ['first', 'second', 'third'].filter(b => this.runners[b]).length + 1;
            this.advanceRunners(side, 4);
            AudioSystem.homeRun(); this.crowdReact('hr'); this.celebrateHomeRun();
            this.announceHomeRun({ runs: hrRuns });
            this.endPlateAppearance(`${name}：ホームラン`, {});
        } else if (pick('triple')) {
            this.hits[side]++;
            this.crowdReact('hit');
            this.announceHit('triple', this.advanceRunners(side, 3));
            this.endPlateAppearance(`${name}：三塁打`, {});
        } else if (pick('double')) {
            this.hits[side]++;
            this.crowdReact('hit');
            this.hitWithRunners('double', null, `${name}：二塁打`);
        } else if (pick('single')) {
            if (this.tryFinePlay('single')) {
                AudioSystem.out(); this.crowdReact('out');
                this.endPlateAppearance(`${name}：ファインプレーでアウト`, { out: true });
                return;
            }
            this.hits[side]++;
            this.crowdReact('hit');
            this.hitWithRunners('single', null, `${name}：ヒット`);
        } else if (pick('strikeout')) {
            AudioSystem.strikeout(); this.crowdReact('strikeout');
            this.announceStrikeout('auto');
            this.endPlateAppearance(`${name}：三振`, { out: true });
        } else {
            // 凡打の半分ほどはゴロとみなしてダブルプレーの判定をする
            if (this.tryError(0.04, Math.random() < 0.6 ? 'ground' : 'fly')) return;
            if (this.tryInfieldHit(0.6)) return; // 凡打の6割ほどがゴロ
            if (this.tryRundown(0.1)) return;
            if (this.tryDoublePlay(0.25)) return;
            if (this.trySacFly(0.3)) return;
            if (this.tryTagUp(0.2)) return;
            if (Math.random() < 0.5 && this.tryAdvanceOnOut(null)) return;
            AudioSystem.out(); this.crowdReact('out');
            this.endPlateAppearance(`${name}：凡打`, { out: true });
        }
    },

    // 守備のエラー（凡打のはずが打者が一塁に生きる）。起きたら true
    // kind: ground（ゴロ）/ fly（フライ）。走者は1つずつ進む。守備側チームの守備力で起きやすさが変わる
    tryError(chance, kind, direction = null) {
        if (this.mode !== 'season') return false;
        const defense = this.battingSide === 'home' ? this.cpuTeam : this.playerTeam;
        const skill = (defense && defense.stats ? defense.stats.fielding.error : 70) + this.defBoost(this.battingSide === 'home' ? 'away' : 'home').error;
        if (Math.random() >= chance * (1 + (70 - skill) / 50)) return false;
        const side = this.battingSide;
        const runs = this.advanceRunners(side, 1);
        this.crowdReact('hit');
        if (this.settings.commentary) {
            const walkOff = side === 'home' && runs > 0 && this.inning >= this.settings.innings && this.score.home > this.score.away;
            Commentary.error({ ours: side === 'home', kind, direction, runs, walkOff });
        }
        const name = side === 'home' ? '' : `${this.cpuBatterTag}：`;
        this.endPlateAppearance(`${name}エラーで出塁`, {});
        return true;
    },

    // ===== 敬遠 =====

    // 相手ベンチが敬遠を選ぶか（あなたの打席の初球の前）。一塁が空いていて得点圏に走者がいるときだけ
    // ・終盤（最終回の1つ前の回から）の1点差以内：35%
    // ・中盤以降（最終回の3つ前の回から）の1点差以内で二、三塁：20%
    // ・終盤（最終回の2つ前の回から）の1点差以内で、長距離砲・代打の切り札が代打に出てきたら +15%
    // （2点差以上で歩かせると、同点や逆転の走者を増やすことになるので敬遠しない）
    shouldCpuWalk() {
        if (this.mode !== 'season' || this.isTop) return false;
        if (this.balls !== 0 || this.strikes !== 0 || this.ibbChecked) return false;
        this.ibbChecked = true; // 1打席1回だけ判定
        const r = this.runners;
        if (r.first || !(r.second || r.third)) return false;
        const n = this.settings.innings;
        const diff = Math.abs(this.score.home - this.score.away);
        let chance = 0;
        if (this.inning >= n - 1 && diff <= 1) chance = 0.35;
        else if (this.inning >= Math.max(2, n - 3) && diff <= 1 && r.second && r.third) chance = 0.2;
        const ph = this.pinchHitter;
        if (ph && this.inning >= n - 2 && diff <= 1 && (ph.type === '長距離砲' || ph.type === '代打の切り札')) chance += 0.15;
        return chance > 0 && Math.random() < chance;
    },

    // あなたの投手が敬遠する（打席の初球の前だけ）
    playerIntentionalWalk() {
        if (this.mode !== 'season' || !this.isTop || this.state !== 'aiming') return;
        if (this.balls !== 0 || this.strikes !== 0) return;
        this.intentionalWalk();
    },

    // 敬遠：打者を一塁へ歩かせる（塁が詰まっていれば押し出し）
    intentionalWalk() {
        const side = this.battingSide;
        const ours = side === 'home'; // あなたの打者が歩かされた
        const loaded = !!(this.runners.first && this.runners.second && this.runners.third);
        this.state = 'ibb';
        this.updatePickoffButton();
        AudioSystem.ball();
        // 歩かされた側から見た、敬遠の前の点差
        const before = ours ? this.score.home - this.score.away : this.score.away - this.score.home;
        const runs = this.forceAdvance(side);
        this.crowdReact(ours ? 'strikeout' : 'hit'); // 歩かされた側の客席からはため息
        // 実況を最後まで聞かせてから次へ（次の投球の実況で途中で切れないように）
        let wait = 0;
        if (this.settings.commentary) {
            const walkOff = ours && runs > 0 && this.inning >= this.settings.innings && this.score.home > this.score.away;
            const pinch = ours ? this.pinchHitter : this.cpuPinch;
            if (ours) this.cpuIbbCount = (this.cpuIbbCount || 0) + 1;
            wait = Commentary.intentionalWalk({
                ibbCount: ours ? this.cpuIbbCount : 0,
                diff: this.score.home - this.score.away - (ours ? runs : 0), // 敬遠の前の、あなたから見た点差
                extra: this.inning > this.settings.innings, last: this.inning >= this.settings.innings,
                ours, runs, walkOff, loaded, team: this.cpuTeam.name, outs: this.outs,
                bases: ['first', 'second', 'third'].filter(b => this.runners[b]),
                pinch: pinch ? pinch.name : '', pinchType: pinch ? pinch.type : '', inning: this.inning,
                tying: runs > 0 && before === -1, goAhead: runs > 0 && before === 0
            });
        }
        const name = ours ? '' : `${this.cpuBatterTag}：`;
        this.endPlateAppearance(runs ? `${name}敬遠で押し出し` : `${name}敬遠`, { wait });
    },

    // ===== 牽制 =====

    // 牽制する塁（一塁を優先、なければ二塁）。なければ null
    pickoffTarget() {
        if (this.runners.first) return 'first';
        if (this.runners.second && !this.runners.third) return 'second';
        return null;
    },

    // 投球モードの「牽制する」ボタンを出すか
    updatePickoffButton() {
        const ibb = document.getElementById('btn-ibb');
        if (ibb) {
            const showIbb = this.mode === 'season' && this.isTop && this.state === 'aiming'
                && this.balls === 0 && this.strikes === 0;
            ibb.classList.toggle('hidden', !showIbb);
        }
        const def = document.getElementById('btn-defsub');
        if (def) {
            const showDef = this.mode === 'season' && this.isTop && this.state === 'aiming'
                && !!this.defBench && this.defIn.home.length < this.defBench.home.length;
            def.classList.toggle('hidden', !showDef);
        }
        const change = document.getElementById('btn-pitcher');
        if (change) {
            const showChange = this.mode === 'season' && this.isTop && this.state === 'aiming'
                && !!this.staff && this.usedPitchers.length < this.staff.length;
            change.classList.toggle('hidden', !showChange);
        }
        const btn = document.getElementById('btn-pickoff');
        if (!btn) return;
        const show = this.mode === 'season' && this.isTop && this.state === 'aiming'
            && !!this.pickoffTarget() && (this.pickoffs || 0) < 3;
        btn.classList.toggle('hidden', !show);
        if (show) btn.textContent = `${this.pickoffTarget() === 'first' ? '一塁' : '二塁'}へ牽制（あと${3 - (this.pickoffs || 0)}）`;
    },

    // 牽制球を投げて結果を出す。outChance はアウトになる確率。done は終わったあとに呼ぶ
    doPickoff(outChance, done) {
        const base = this.pickoffTarget();
        if (!base) { done(); return; }
        this.pickoffs = (this.pickoffs || 0) + 1;
        this.state = 'pickoff';
        this.updatePickoffButton();
        const ours = this.isTop; // あなたの投手が投げた牽制
        GameEngine.throwPitch(GameEngine.basePositions.mound, GameEngine.basePositions[base], 350);
        this.showResult(`${base === 'first' ? '一塁' : '二塁'}へ牽制`);

        this.later(() => {
            GameEngine.ball.visible = false;
            const out = Math.random() < outChance;
            if (out) {
                this.runners[base] = null;
                this.outs++;
                AudioSystem.out();
                this.crowdReact('strikeout');
            } else {
                AudioSystem.catchBall();
            }
            if (this.settings.commentary) {
                const threeOuts = out && this.outs >= 3;
                const last = this.inning >= this.settings.innings;
                // このスリーアウトで試合が終わるか（あなたの勝ち：最終回以降の表にリード / 負け：裏にリードされている）
                const gameOver = threeOuts && last && (ours ? this.score.home > this.score.away : this.score.home < this.score.away);
                const lead = this.score.home - this.score.away;
                Commentary.pickoff({
                    ours, out, base, threeOuts, gameOver, outs: this.outs,
                    pitcher: ours && this.pitcher ? this.pitcher.name : '',
                    close: last && Math.abs(lead) <= 2
                });
            }
            this.showResult(out ? '牽制アウト！' : 'セーフ');
            this.updateUI();
            if (this.outs >= 3) {
                this.state = 'result';
                this.resetCount();
                this.later(() => this.endHalfInning(), 1800);
                return;
            }
            this.later(done, 1100);
        }, 450);
    },

    // 相手投手の牽制（あなたの走者が狙われる）
    cpuPickoff() {
        this.doPickoff(0.04, () => this.startPitching(true));
    },

    // あなたの投手の牽制（投球モード）
    playerPickoff() {
        if (this.mode !== 'season' || !this.isTop || this.state !== 'aiming' || (this.pickoffs || 0) >= 3) return;
        // 同じ打席で何度も投げるほど走者が警戒してアウトになりにくい
        const chance = [0.08, 0.05, 0.03][this.pickoffs || 0];
        this.doPickoff(chance, () => this.readyToPitch());
    },

    // ボーク（投球動作の反則で走者が1つずつ進む）。走者がいるときだけ。起きたら true
    tryBalk() {
        if (this.mode !== 'season') return false;
        const r = this.runners;
        if (!r.first && !r.second && !r.third) return false;
        if (Math.random() >= 0.015) return false;

        const side = this.battingSide;
        const ours = side === 'home'; // 相手投手のボーク（あなたの攻撃）
        const runs = r.third ? 1 : 0;
        const moved = ['first', 'second', 'third'].filter(b => r[b]); // 進んだ走者の元の塁
        // 進んだ側から見た、ボークの前の点差
        const before = ours ? this.score.home - this.score.away : this.score.away - this.score.home;
        this.runners = { first: null, second: r.first, third: r.second };
        this.addRuns(side, runs);
        if (this.paStart) this.paStart.score[side] += runs; // 打者の打点にはしない
        GameEngine.animations.pitcher.windup = false;
        AudioSystem.ball();
        this.crowdReact('hit');
        // 実況を最後まで聞かせてから次の投球へ
        let wait = 2400;
        if (this.settings.commentary) {
            const walkOff = ours && runs > 0 && this.inning >= this.settings.innings && this.score.home > this.score.away;
            const pit = ours ? this.cpuPitcher : this.pitcher;
            wait = Math.max(wait, Commentary.balk({
                ours, runs, walkOff, moved, outs: this.outs, pitcher: pit ? pit.name : '',
                bases: ['first', 'second', 'third'].filter(b => this.runners[b]),
                tying: runs > 0 && before === -1, goAhead: runs > 0 && before === 0,
                first: runs > 0 && this.score.home + this.score.away === 1,
                late: this.inning >= this.settings.innings - 1
            }) || 0);
        }
        this.showResult(runs ? 'ボーク！ 1点が入る' : 'ボーク！ 走者が進む');
        this.updateUI();
        if (this.checkWalkOff()) return true;
        this.state = 'result';
        this.later(() => (this.isTop ? this.readyToPitch() : this.startPitching(true)), wait);
        return true;
    },

    // 暴投（ボール球がそれて走者が1つずつ進む）。走者がいるときだけ。起きたら true
    tryWildPitch() {
        if (this.mode !== 'season') return false;
        const r = this.runners;
        if (!r.first && !r.second && !r.third) return false;
        const pitch = this.currentPitch || {};
        const breaking = ['curve', 'slider', 'forkball', 'sinker'].includes(pitch.type);
        if (Math.random() >= (breaking ? 0.06 : 0.03)) return false;

        const side = this.battingSide;
        const ours = side === 'home'; // 相手投手の暴投（あなたの攻撃）
        const runs = r.third ? 1 : 0;
        const moved = ['first', 'second', 'third'].filter(b => r[b]); // 進んだ走者の元の塁
        // 進んだ側から見た、暴投の前の点差
        const before = ours ? this.score.home - this.score.away : this.score.away - this.score.home;
        this.runners = { first: null, second: r.first, third: r.second };
        this.addRuns(side, runs);
        if (this.paStart) this.paStart.score[side] += runs; // 打者の打点にはしない
        this.crowdReact('hit');
        // 実況を最後まで聞かせてから次の投球へ
        let wait = 2200;
        if (this.settings.commentary) {
            const walkOff = ours && runs > 0 && this.inning >= this.settings.innings && this.score.home > this.score.away;
            const pit = ours ? this.cpuPitcher : this.pitcher;
            wait = Math.max(wait, Commentary.wildPitch({
                ours, runs, walkOff, moved, outs: this.outs, pitcher: pit ? pit.name : '',
                pitchName: breaking ? this.getPitchName(pitch.type) : '',
                bases: ['first', 'second', 'third'].filter(b => this.runners[b]),
                tying: runs > 0 && before === -1, goAhead: runs > 0 && before === 0,
                first: runs > 0 && this.score.home + this.score.away === 1,
                late: this.inning >= this.settings.innings - 1
            }) || 0);
        }
        this.showResult(runs ? '暴投！ 1点が入る' : '暴投！ 走者が進む');
        this.updateUI();
        if (this.checkWalkOff()) return true;
        this.state = 'result';
        this.later(() => (this.isTop ? this.readyToPitch() : this.startPitching()), wait);
        return true;
    },

    // 振り逃げ（空振り三振の球をキャッチャーがそらす）。一塁が空いているか2アウトのときだけ。起きたら true
    // 打者は一塁へ、塁が詰まっていれば走者も押し出される。三振は記録されるがアウトにはならない
    tryDroppedThird() {
        if (this.mode !== 'season') return false;
        if (this.runners.first && this.outs < 2) return false;
        const pitch = this.currentPitch || {};
        const breaking = ['curve', 'slider', 'forkball', 'sinker'].includes(pitch.type);
        if (Math.random() >= (breaking ? 0.12 : 0.06)) return false;
        const side = this.battingSide;
        AudioSystem.strikeout();
        // キャッチャーがすぐ拾って一塁へ送球すれば、振り逃げならずの三振（アウト）
        if (Math.random() < 0.55) {
            AudioSystem.out(); this.crowdReact('strikeout');
            if (this.settings.commentary) {
                Commentary.droppedThirdOut({ ours: side === 'home', outs: this.outs + 1, loaded: !!(this.runners.first && this.runners.second && this.runners.third) });
            }
            const who = side === 'home' ? '' : `${this.cpuBatterTag}：`;
            this.endPlateAppearance(`${who}振り逃げならず 三振`, { out: true });
            return true;
        }
        const runs = this.forceAdvance(side);
        this.crowdReact('hit');
        if (this.settings.commentary) {
            const walkOff = side === 'home' && runs > 0 && this.inning >= this.settings.innings && this.score.home > this.score.away;
            Commentary.droppedThird({ ours: side === 'home', runs, walkOff });
        }
        const name = side === 'home' ? '' : `${this.cpuBatterTag}：`;
        this.endPlateAppearance(`${name}振り逃げ！`, {});
        return true;
    },

    // 犠牲フライ（三塁に走者がいて2アウト未満の外野フライ）。成立したら true
    // 打者はアウト、三塁走者がタッチアップして1点
    trySacFly(chance, direction = null) {
        if (this.mode !== 'season' || !this.runners.third || this.outs >= 2) return false;
        if (Math.random() >= chance) return false;
        const side = this.battingSide;
        this.runners.third = null;
        // 15%でホームへの送球が間に合ってタッチアウト（打者と走者のダブルプレー）
        if (Math.random() < 0.15) {
            this.outs++; // 走者（打者のアウトは endPlateAppearance で数える）
            AudioSystem.out(); this.crowdReact('strikeout');
            if (this.settings.commentary) {
                Commentary.tagUp({ ours: side === 'home', base: 'home', out: true, direction, threeOuts: this.outs + 1 >= 3 });
            }
            const name = side === 'home' ? '' : `${this.cpuBatterTag}：`;
            this.endPlateAppearance(`${name}タッチアップ ホームでアウト`, { out: true });
            return true;
        }
        AudioSystem.catchBall();
        this.addRuns(side, 1);
        this.crowdReact('hit');
        if (this.settings.commentary) {
            const walkOff = side === 'home' && this.inning >= this.settings.innings && this.score.home > this.score.away;
            Commentary.sacFly({ ours: side === 'home', direction, walkOff });
        }
        const name = side === 'home' ? '' : `${this.cpuBatterTag}：`;
        this.endPlateAppearance(`${name}犠牲フライ！`, { out: true });
        return true;
    },

    // タッチアップで二塁走者が三塁へ（三塁が空いていて2アウト未満の外野フライ）。起きたら true
    tryTagUp(chance, direction = null) {
        if (this.mode !== 'season' || !this.runners.second || this.runners.third || this.outs >= 2) return false;
        if (Math.random() >= chance) return false;
        const side = this.battingSide;
        this.runners.third = this.runners.second;
        this.runners.second = null;
        AudioSystem.catchBall();
        this.crowdReact(side === 'home' ? 'hit' : 'out');
        if (this.settings.commentary) {
            Commentary.tagUp({ ours: side === 'home', base: 'third', out: false, direction });
        }
        const name = side === 'home' ? '' : `${this.cpuBatterTag}：`;
        this.endPlateAppearance(`${name}フライ アウト（タッチアップで三塁へ）`, { out: true });
        return true;
    },

    // 進塁打（内野ゴロで打者はアウト、その間に走者が進む）。2アウト未満で走者がいるとき。起きたら true
    // 三塁走者は35%で生還。二塁走者は右方向のゴロなら75%、それ以外は35%で三塁へ。一塁走者だけなら50%で二塁へ
    tryAdvanceOnOut(direction = null) {
        if (this.mode !== 'season' || this.outs >= 2) return false;
        const r = this.runners;
        if (!r.first && !r.second && !r.third) return false;
        const right = direction === null ? Math.random() < 0.5 : direction > 0;
        let kind = null;
        if (r.third && Math.random() < 0.35) kind = 'score';
        else if (r.second && !r.third && Math.random() < (right ? 0.75 : 0.35)) kind = 'third';
        else if (r.first && !r.second && Math.random() < 0.5) kind = 'second';
        if (!kind) return false;

        const side = this.battingSide;
        const before = side === 'home' ? this.score.home - this.score.away : this.score.away - this.score.home;
        let runs = 0;
        if (kind === 'score') {
            runs = 1;
            this.runners.third = null;
            // 後ろの走者も詰まっていれば押し出されるように進む
            if (r.second) { this.runners.third = r.second; this.runners.second = null; }
            if (r.first && !this.runners.second) { this.runners.second = r.first; this.runners.first = null; }
            this.addRuns(side, 1);
        } else if (kind === 'third') {
            this.runners.third = r.second; this.runners.second = null;
            if (r.first) { this.runners.second = r.first; this.runners.first = null; }
        } else {
            this.runners.second = r.first; this.runners.first = null;
        }
        AudioSystem.out();
        this.crowdReact(side === 'home' ? 'hit' : 'out');
        if (this.settings.commentary) {
            const last = this.inning >= this.settings.innings;
            const walkOff = runs > 0 && side === 'home' && last && this.score.home > this.score.away;
            Commentary.advanceOnOut({
                ours: side === 'home', kind, direction, walkOff, outs: this.outs + 1,
                tying: runs > 0 && before === -1, goAhead: runs > 0 && before === 0,
                late: last || this.inning >= this.settings.innings - 2,
                first: runs > 0 && this.score.home + this.score.away === 1,
                bases: ['first', 'second', 'third'].filter(b => this.runners[b])
            });
        }
        const name = side === 'home' ? '' : `${this.cpuBatterTag}：`;
        const label = kind === 'score' ? `${name}内野ゴロの間に1点` : kind === 'third' ? `${name}進塁打（走者三塁へ）` : `${name}進塁打（走者二塁へ）`;
        this.endPlateAppearance(label, { out: true });
        return true;
    },

    // 挟殺プレー（内野ゴロで三塁走者が飛び出し、三本間に挟まれる）。三塁に走者がいて2アウト未満。起きたら true
    // 80%は走者がタッチアウト、20%は送球ミスで生還。どちらも打者は一塁へ、ほかの走者は1つ進む
    tryRundown(chance) {
        if (this.mode !== 'season' || !this.runners.third || this.outs >= 2) return false;
        if (Math.random() >= chance) return false;
        const side = this.battingSide;
        const ours = side === 'home'; // あなたのチームの走者が挟まれた
        const out = Math.random() < 0.8;
        const r = this.runners;
        this.runners = { first: this.newRunner(), second: r.first, third: r.second };
        if (out) {
            this.outs++;
            AudioSystem.out();
            this.crowdReact(ours ? 'strikeout' : 'out');
        } else {
            this.addRuns(side, 1);
            this.crowdReact(ours ? 'hit' : 'strikeout');
        }
        if (this.settings.commentary) {
            const walkOff = !out && ours && this.inning >= this.settings.innings && this.score.home > this.score.away;
            Commentary.rundown({ ours, out, walkOff, threeOuts: this.outs >= 3 });
        }
        const name = ours ? '' : `${this.cpuBatterTag}：`;
        this.endPlateAppearance(out ? `${name}挟殺プレーでアウト` : `${name}挟殺プレーの間に生還！`, {});
        return true;
    },

    // ダブルプレー（一塁に走者がいて2アウト未満の内野ゴロ）。成立したら true
    // 一塁走者と打者がアウト。ほかの走者はそのまま
    tryDoublePlay(chance, direction = null) {
        if (this.mode !== 'season' || !this.runners.first || this.outs >= 2) return false;
        if (Math.random() >= chance) return false;
        // 25%は一塁走者の激しいスライディングでゲッツー崩し（走者だけアウト、打者は一塁セーフ）
        if (Math.random() < 0.25) {
            const ours = this.battingSide === 'home'; // あなたのチームの走者が崩した
            this.runners.first = this.newRunner();
            this.outs++;
            AudioSystem.out();
            this.crowdReact(ours ? 'hit' : 'out');
            if (this.settings.commentary) Commentary.breakUpDoublePlay({ ours, direction });
            const name = ours ? '' : `${this.cpuBatterTag}：`;
            this.endPlateAppearance(`${name}ゲッツー崩し！ 打者は一塁セーフ`, {});
            return true;
        }
        this.runners.first = null;
        this.outs++; // 一塁走者（打者のアウトは endPlateAppearance で数える）
        AudioSystem.out(); this.crowdReact('strikeout');
        if (this.settings.commentary) {
            Commentary.doublePlay({ ours: this.battingSide !== 'home', direction, threeOuts: this.outs + 1 >= 3 });
        }
        const name = this.battingSide === 'home' ? '' : `${this.cpuBatterTag}：`;
        this.endPlateAppearance(`${name}ダブルプレー！`, { out: true });
        return true;
    },

    // ===== イニング・試合の進行 =====

    // ノーヒットノーランを意識し始める回（9イニングなら6回）
    get noHitWatchInning() {
        return Math.max(2, Math.ceil(this.settings.innings * 0.6));
    },

    // 相手をノーヒット・無得点に抑えているか
    get noHitAlive() {
        return this.mode === 'season' && this.hits.away === 0 && this.score.away === 0;
    },

    // ノーヒットノーラン目前の実況（最終回の表の始めと、あと一人の場面。同じ場面では一度だけ）
    announceNoHitWatch() {
        if (!this.isTop || !this.settings.commentary || !this.noHitAlive) return;
        // この表を抑えれば試合が終わる場面だけ（最終回以降で、ホームがリード）
        if (this.inning < this.settings.innings || this.score.home <= this.score.away) return;
        const key = `${this.inning}-${this.outs}`;
        if (this.noHitSaid[key] || (this.outs !== 0 && this.outs !== 2)) return;
        this.noHitSaid[key] = true;
        Commentary.noHitWatch({ outsLeft: 3 - this.outs, perfect: !this.awayReached, inning: this.inning });
    },

    // 終盤に相手の初ヒットが出たら、ノーヒットノーランが途切れたことを実況する
    checkNoHitBroken() {
        if (this.noHitBroken || !this.isTop || this.mode !== 'season' || this.hits.away !== 1) return;
        this.noHitBroken = true;
        if (this.settings.commentary && this.inning >= this.noHitWatchInning) {
            Commentary.noHitBroken({ inning: this.inning, perfect: !this.awayReached });
        }
    },

    // タイブレークの回か（試合モードの延長で、設定がありのとき）
    get isTiebreak() {
        return this.mode === 'season' && this.settings.tiebreak !== false && this.inning > this.settings.innings;
    },

    // 延長の回なら「延長」（回の表示につける）
    get extraLabel() {
        return this.mode === 'season' && this.inning > this.settings.innings ? '延長' : '';
    },

    // 延長戦の最後の回（規定の回＋3）
    get maxInning() {
        return this.settings.innings + 3;
    },

    // コールドゲームになる回（この回の攻撃が終わった時点から判定）
    get calledInning() {
        return { 3: 2, 5: 3, 9: 5 }[this.settings.innings] || Math.ceil(this.settings.innings * 0.55);
    },

    // コールドゲームの判定。表の終わりはホームの10点リード、裏の終わりはどちらかの10点リード
    checkCalledGame() {
        if (this.mode !== 'season' || this.settings.calledGame === false) return false;
        if (this.inning < this.calledInning || this.inning >= this.settings.innings) return false;
        const diff = this.score.home - this.score.away;
        if (this.isTop ? diff >= 10 : Math.abs(diff) >= 10) {
            this.endGame(false, true);
            return true;
        }
        return false;
    },

    endHalfInning() {
        const last = this.settings.innings;
        if (this.checkCalledGame()) return;

        if (this.isTop) {
            // 最終回の表が終わってホームがリードしていれば裏は行わない
            if (this.inning >= last && this.score.home > this.score.away) {
                this.endGame(false);
                return;
            }
            this.isTop = false;
        } else {
            if (this.inning >= last) {
                // 同点なら延長戦（試合モードで設定がありのとき、最大3イニング）
                const canExtend = this.mode === 'season' && this.settings.extraInnings !== false
                    && this.score.home === this.score.away && this.inning < this.maxInning;
                if (!canExtend) {
                    this.endGame(false);
                    return;
                }
                this.isTop = true;
                this.inning++;
                if (this.settings.commentary) {
                    Commentary.extraInnings({ inning: this.inning, first: this.inning === last + 1, final: this.inning === this.maxInning, tiebreak: this.isTiebreak });
                }
                this.showResult(this.inning === last + 1 ? '同点！ 延長戦へ' : `延長${this.inning}回へ`);
                this.later(() => this.startHalfInning(), 2600);
                return;
            }
            this.isTop = true;
            this.inning++;
        }

        this.showResult('チェンジ');
        this.later(() => this.startHalfInning(), 1500);
    },

    // ゲーム終了
    endGame(walkOff, called = false) {
        this.clearTimers();
        this.state = 'over';
        // シーズン戦なら結果を記録して、ほかの試合も進める
        const league = this.leagueMode && this.mode === 'season' && League.active ? League.recordGame(this) : null;
        // 最終戦で優勝が決まったら、結果の画面の前に優勝の演出を見せる
        if (league && league.finished && league.rank === 1) {
            this.celebrateChampion(() => this.showGameResult(walkOff, called, league, true));
            return;
        }
        this.showGameResult(walkOff, called, league, false);
    },

    // シーズン優勝の演出（花火・胴上げ・実況・タイトル紹介）。タップで早送り
    celebrateChampion(next) {
        const me = League.team(League.data.teamId);
        const r = League.data.records[League.data.teamId];
        const record = `${r.w}勝${r.l}敗${r.d ? r.d + '分' : ''}`;
        // あなたのチームの選手が取った打撃タイトル
        const lead = League.leaders() || {};
        const titles = [
            ['首位打者', lead.avg, s => League.formatAvg(s.h / s.ab)],
            ['本塁打王', lead.hr, s => `${s.hr}本`],
            ['打点王', lead.rbi, s => `${s.rbi}打点`]
        ].filter(([key, s]) => s && s.team === me.id && (key === '首位打者' || s[key === '本塁打王' ? 'hr' : 'rbi'] > 0))
            .map(([label, s, val]) => ({ label, name: s.name, value: val(s) }));
        // 投手のタイトル
        const pl = League.pitchingLeaders() || {};
        [['最多勝', pl.w, s => `${s.w}勝`], ['最優秀防御率', pl.era, s => League.formatEra(s)], ['最多奪三振', pl.k, s => `${s.k}個`]]
            .filter(([, s]) => s && s.team === me.id)
            .forEach(([label, s, val]) => titles.push({ label, name: s.name, value: val(s) }));

        const banner = document.getElementById('champion-banner');
        if (banner) {
            banner.querySelector('.champ-team').textContent = `${me.logo} ${me.name}`;
            banner.querySelector('.champ-record').textContent = `シーズン ${record}`;
            banner.querySelector('.champ-titles').innerHTML = titles
                .map(t => `<div>${t.label}　${this.escapeHtml(t.name)}（${t.value}）</div>`).join('');
            banner.classList.remove('hidden');
            void banner.offsetWidth; // アニメーションをやり直す
            banner.classList.add('show');
            // 画面全体をおおうので、タップはここで受けて早送りする
            banner.onpointerdown = () => this.skipAfterglow();
        }
        const container = document.getElementById('game-container');
        if (container) container.classList.add('champion');
        AudioSystem.crowdStop();
        if (this.settings.crowd) AudioSystem.cheer(1);
        // 大きな花火のあと、もう一度打ち上げる
        const finale = GameEngine.launchGrandFinale();
        this.later(() => GameEngine.launchFireworks(9), finale + 400);
        let speech = 0;
        if (this.settings.commentary) {
            speech = Commentary.championship({
                team: me.name, record,
                won: this.score.home > this.score.away,
                draw: this.score.home === this.score.away,
                home: this.score.home, away: this.score.away,
                titles
            });
        }
        this.afterAfterglow(() => {
            GameEngine.clearFireworks();
            next();
        }, Math.max(finale + 4500, speech + 1500, 11000));
    },

    // 試合結果の画面を出す（champion: 優勝の演出を見せたあと）
    showGameResult(walkOff, called, league, champion) {
        GameEngine.stop();
        AudioSystem.crowdStop();
        // 最後に勝敗に応じた歓声／ため息（優勝のときはもう歓声を上げた）
        if (this.settings.crowd && !champion) {
            if (this.score.home > this.score.away) AudioSystem.cheer(walkOff ? 1 : 0.8);
            else if (this.score.home < this.score.away) AudioSystem.groan(0.6);
        }
        this.showScreen('screen-result');
        const won = this.score.home > this.score.away;
        const comeback = won && (this.maxDeficit || 0) > 0; // 一度でもリードされてからの勝ち
        const shutout = won && this.score.away === 0;         // 相手を0点に抑えた勝ち
        const noHitter = shutout && this.hits.away === 0;    // ヒットも1本も許さなかった
        const perfect = noHitter && !this.awayReached;       // 走者を一人も出さなかった
        if (champion) {
            // 優勝の実況はもう流した
        } else if (won && this.settings.commentary) {
            const info = {
                team: this.playerTeam.name,
                home: this.score.home,
                away: this.score.away,
                inning: this.inning,
                extra: this.inning > this.settings.innings,
                deficit: this.maxDeficit || 0,
                shutout, noHitter, perfect,
                retired: this.inning * 3
            };
            if (called) Commentary.calledGame({ ...info, won: true, comeback, topOnly: this.isTop, noHitter, perfect });
            else if (walkOff) Commentary.walkOffWin({ ...info, flip: !!this.walkOffFlip, comeback });
            else if (comeback) Commentary.comebackWin(info);
            else if (shutout) Commentary.shutoutWin(info);
        } else if (this.score.home === this.score.away && this.mode === 'season' && this.settings.commentary) {
            Commentary.drawGame({ inning: this.inning, extra: this.inning > this.settings.innings });
        } else if (called && this.settings.commentary) {
            Commentary.calledGame({ won: false, home: this.score.home, away: this.score.away, inning: this.inning, topOnly: this.isTop });
        }
        // シーズンが終わったら、MVPを発表する（試合の実況のあとに続ける）
        if (league && league.finished && this.settings.commentary) {
            const m = League.mvp();
            if (m) Commentary.mvp({ label: m.label, name: m.s.name, team: m.team.name, kind: m.kind, titles: m.titles, line: m.line, champion: m.label === 'リーグMVP' });
        }

        const resultTitle = document.getElementById('result-title');
        const resultScore = document.getElementById('result-score');
        const resultStats = document.getElementById('result-stats');

        if (resultTitle) {
            if (this.score.home > this.score.away) {
                resultTitle.textContent = called ? (perfect ? 'コールド勝ち！ 完全試合！' : noHitter ? 'コールド勝ち！ ノーヒットノーラン！' : 'コールド勝ち！') : walkOff
                    ? (this.walkOffFlip ? '逆転サヨナラ勝ち！' : 'サヨナラ勝ち！')
                    : comeback ? '逆転勝ち！'
                    : perfect ? '完全試合！'
                    : noHitter ? 'ノーヒットノーラン！'
                    : shutout ? '完封勝ち！' : '勝利！';
            } else if (this.score.home < this.score.away) {
                resultTitle.textContent = called ? 'コールド負け…' : '敗戦…';
            } else {
                resultTitle.textContent = '引き分け';
            }
        }

        if (resultScore) {
            resultScore.textContent = `${this.cpuTeam.nickname} ${this.score.away} - ${this.score.home} ${this.playerTeam.nickname}`;
        }

        const retryBtn = document.querySelector('#screen-result [data-action="retry"]');
        const leagueBtn = document.querySelector('#screen-result [data-action="league-show"]');
        if (retryBtn) retryBtn.classList.toggle('hidden', !!league);
        if (leagueBtn) leagueBtn.classList.toggle('hidden', !league);

        if (resultStats) {
            resultStats.innerHTML = `
                ${league ? this.leagueResultHtml(league) : ''}
                <div class="stat-row">
                    <span>${this.playerTeam.nickname} 安打: ${this.hits.home}</span>
                    <span>${this.cpuTeam.nickname} 安打: ${this.hits.away}</span>
                </div>
                ${this.pitchingDecisionHtml()}
                ${this.lineupResultHtml(won)}
            `;
        }
    },

    // シーズン戦の試合結果に出す、通算成績・順位・ほかの試合の結果
    leagueResultHtml(res) {
        const r = League.data.records[League.data.teamId];
        const others = res.otherGames.map(g => {
            const h = League.team(g.home), a = League.team(g.away);
            return `<div class="lg-other">${this.escapeHtml(a.nickname)} ${g.ar} - ${g.hr} ${this.escapeHtml(h.nickname)}</div>`;
        }).join('');
        const head = res.finished
            ? (res.rank === 1 ? '🏆 シーズン優勝！' : `シーズン終了　${res.rank}位`)
            : `現在${res.rank}位`;
        return `<div class="lg-result">
            <div class="lg-result-head">${head}</div>
            <div>シーズン ${r.w}勝${r.l}敗${r.d ? r.d + '分' : ''}（${League.data.played}/${League.data.schedule.length}試合）</div>
            ${others ? `<div class="lg-others">ほかの試合 ${others}</div>` : ''}
        </div>${res.finished ? League.mvpHtml() : ''}`;
    },

    // 試合結果の画面に出す、あなたのチームの打撃成績（勝ったときはヒーローも）
    lineupResultHtml(won) {
        if (this.mode !== 'season' || !this.lineup) return '';
        const line = (b) => [b.h ? `${b.h}安打` : '', b.hr ? `${b.hr}本塁打` : '', b.rbi ? `${b.rbi}打点` : ''].filter(Boolean).join(' ');
        const rows = this.lineup.home.map(b => `
            <div class="lineup-row">
                <span class="lu-slot">${b.slot}</span><span class="lu-pos">${b.pos}</span><span class="lu-name">${this.escapeHtml(b.name)}</span>
                <span class="lu-ab">${b.ab}打数${b.h}安打</span><span class="lu-note">${[b.hr ? `${b.hr}本塁打` : '', b.rbi ? `${b.rbi}打点` : ''].filter(Boolean).join(' ')}</span>
            </div>`).join('');
        // ヒーロー：本塁打・打点・安打の多い選手
        let hero = '';
        if (won) {
            const score = (b) => b.hr * 3 + b.rbi * 2 + b.h;
            const best = this.lineup.home.reduce((a, b) => (score(b) > score(a) ? b : a));
            if (score(best) > 0) hero = `<div class="lineup-hero">今日のヒーロー：${this.escapeHtml(best.name)}（${line(best)}）</div>`;
        }
        return `<div class="lineup-box"><div class="lineup-title">${this.escapeHtml(this.playerTeam.nickname)} 打撃成績</div>${rows}${hero}</div>`;
    },

    // 球種ボタンを、いまの投手の持ち球に合わせて作り直す
    renderPitchButtons() {
        const box = document.querySelector('#pitching-controls .pitch-selector');
        if (!box) return;
        const pitches = this.pitcher ? this.pitcher.pitches : ['fastball', 'curve', 'slider', 'changeup'];
        if (!pitches.includes(this.pitchType)) this.pitchType = pitches[0];
        box.innerHTML = '';
        box.style.gridTemplateColumns = `repeat(${pitches.length}, 1fr)`;
        pitches.forEach(type => {
            const btn = document.createElement('button');
            btn.className = 'btn btn-pitch pitch-btn';
            btn.dataset.pitch = type;
            const name = this.getPitchName(type);
            btn.innerHTML = (name === 'チェンジアップ' ? 'チェンジ<br>アップ' : name)
                + (this.pitcher && this.pitcher.best === type ? '<small>得意</small>' : '');
            btn.addEventListener('click', (e) => {
                this.selectPitchType(type);
                e.stopPropagation();
            });
            box.appendChild(btn);
        });
        this.highlightPitchType();
    },

    // 能力の評価（S〜D）
    grade(v) {
        return v >= 90 ? 'S' : v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : 'D';
    },

    // スタミナの評価（投げられる球数の目安。先発は90球前後、抑えは25球前後）
    staminaGrade(v) {
        return v >= 90 ? 'S' : v >= 70 ? 'A' : v >= 50 ? 'B' : v >= 35 ? 'C' : 'D';
    },

    maxKmh(p) {
        return Math.round(128 + p.velocity * 0.28 + 2);
    },

    // 投手交代の画面を開く（投球前のみ）
    openPitcherPanel() {
        if (this.state !== 'aiming' || !this.staff) return;
        const panel = document.getElementById('pitcher-panel');
        const list = document.getElementById('pitcher-list');
        if (!panel || !list) return;
        this.state = 'pitcherchange';
        this.updatePickoffButton();
        list.innerHTML = '';
        this.staff.forEach(p => {
            const current = p === this.pitcher;
            const used = !current && this.usedPitchers.includes(p.id);
            const card = document.createElement('button');
            card.className = 'pitcher-card' + (current ? ' current' : '') + (used ? ' used' : '');
            card.disabled = current || used;
            const tag = current ? `登板中（${this.pitchCount}球）` : used ? '降板' : p.role;
            // シーズン戦なら、その投手のシーズン成績
            const ss = this.leagueMode && League.active ? League.pitcherSeason(this.playerTeam.id, p.id) : null;
            const season = ss ? `<div class="pc-season">今シーズン ${ss.g}試合 ${ss.w}勝${ss.l}敗${ss.sv ? ss.sv + 'S' : ''}　防御率 ${League.formatEra(ss)}　${ss.k}奪三振</div>` : '';
            card.innerHTML = `
                <div class="pc-head"><span class="pc-name">${p.name}</span><span class="pc-type">${p.type}</span><span class="pc-tag">${tag}</span></div>
                <div class="pc-stats">
                    <span>最速 ${this.maxKmh(p)}km/h</span>
                    <span>制球 <b>${this.grade(p.control)}</b></span>
                    <span>変化 <b>${this.grade(p.movement)}</b></span>
                    <span>スタミナ <b>${this.staminaGrade(p.endurance)}</b></span>
                </div>
                <div class="pc-pitches">${p.pitches.map(t => this.getPitchName(t) + (t === p.best ? '★' : '')).join('・')}</div>
                <div class="pc-desc">${p.desc}</div>${season}`;
            if (!card.disabled) card.addEventListener('click', (e) => {
                e.stopPropagation();
                this.changePitcher(p);
            });
            list.appendChild(card);
        });
        panel.classList.remove('hidden');
    },

    closePitcherPanel() {
        const panel = document.getElementById('pitcher-panel');
        if (panel) panel.classList.add('hidden');
    },

    // 投手交代
    changePitcher(next) {
        if (this.state !== 'pitcherchange' || !next || next === this.pitcher) return;
        const prev = this.pitcher;
        const prevCount = this.pitchCount;
        const tired = this.fatigue > 0;
        this.closePitcherPanel();
        this.pitcher = next;
        this.pitcherStat('home'); // 登板した投手を成績に入れる
        if (!this.usedPitchers.includes(next.id)) this.usedPitchers.push(next.id);
        this.pitchCount = 0;
        this.runsAllowed = 0;
        this.recentPitches = [];
        this.tiredSaid = false;
        this.renderPitchButtons();
        this.showResult(`投手交代：${prev.name} → ${next.name}`);
        if (this.settings.commentary) {
            Commentary.pitcherChange({
                from: prev.name, to: next.name, type: next.type, role: next.role,
                count: prevCount, tired, maxKmh: this.maxKmh(next),
                best: this.getPitchName(next.best), last: this.usedPitchers.length >= this.staff.length
            });
        }
        this.state = 'aiming';
        this.updateUI();
        this.updatePickoffButton();
        const hint = document.querySelector('#pitching-controls .control-hint');
        if (hint) hint.textContent = `${this.getPitchName(this.pitchType)}：コースをタップして投球`;
    },

    // 球種選択
    selectPitchType(type) {
        this.pitchType = type;
        this.highlightPitchType();
        const hint = document.querySelector('#pitching-controls .control-hint');
        if (hint) hint.textContent = `${this.getPitchName(type)}：コースをタップして投球`;
    },

    highlightPitchType() {
        document.querySelectorAll('.pitch-btn').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.pitch === this.pitchType);
        });
    },

    getPitchName(type) {
        const names = {
            fastball: '直球',
            curve: 'カーブ',
            slider: 'スライダー',
            changeup: 'チェンジアップ',
            sinker: 'シンカー',
            forkball: 'フォーク'
        };
        return names[type] || '直球';
    },

    // ステール（投球の合間のみ。先頭の走者が次の空いている塁を狙う）
    handleSteal() {
        if (this.mode !== 'season' || this.isTop || this.outs >= 3 || !['idle', 'result', 'windup'].includes(this.state)) return;

        const candidates = ['third', 'second', 'first'];
        const nextOf = { first: 'second', second: 'third', third: 'home' };
        const base = candidates.find(b => this.runners[b] && (nextOf[b] === 'home' || !this.runners[nextOf[b]]));

        if (!base) {
            this.showResult('盗塁できる走者がいません');
            return;
        }

        // ランナーの足の速さ（俊足ほど決まりやすい）。相手が守備固めで強肩の選手を入れていると刺されやすい
        const runnerObj = this.runners[base];
        const speed = this.runnerSpeed(runnerObj);
        const successRate = (base === 'third' ? 0.25 : 0.55) + (speed - 70) * 0.012 - this.defBoost('away').arm * 0.01;
        const rname = runnerObj && runnerObj.name ? runnerObj.name : '';

        if (Math.random() < successRate) {
            const to = nextOf[base];
            const runner = this.runners[base];
            this.runners[base] = null;
            if (to === 'home') {
                this.addRuns('home', 1);
                this.showResult('ホームスチール成功！');
            } else {
                this.runners[to] = runner;
                this.showResult('盗塁成功！');
            }
            if (this.settings.commentary) {
                const walkOff = to === 'home' && this.inning >= this.settings.innings && this.score.home > this.score.away;
                Commentary.steal({ success: true, to, walkOff, name: rname, fast: speed >= 80 });
            }
            this.updateUI();
            this.checkWalkOff();
        } else {
            this.runners[base] = null;
            this.outs++;
            this.showResult('盗塁失敗…');
            if (this.settings.commentary) {
                // スリーアウトで試合が終わるか（最終回以降の裏で負けているとき）
                const gameOver = this.outs >= 3 && this.inning >= this.settings.innings && this.score.home < this.score.away;
                Commentary.steal({ success: false, to: nextOf[base], threeOuts: this.outs >= 3, gameOver, scoring: base !== 'first', name: rname, fast: speed >= 80 });
            }
            this.updateUI();
            if (this.outs >= 3) {
                this.clearTimers();
                this.state = 'result';
                this.resetCount();
                this.later(() => this.endHalfInning(), 1500);
            }
        }
    },

    // スクイズ失敗
    // kind: 'home'  打球が強く、本塁へ送球されて三塁ランナーがタッチアウト（打者は一塁へ、ほかの走者は1つ進む）
    //       'popup' 小フライになって捕られ、飛び出した三塁ランナーも戻れずダブルプレー
    squeezeFail(kind) {
        const r = this.runners;
        AudioSystem.out(); this.crowdReact('out');
        this.outs++; // 三塁ランナー
        if (kind === 'home') {
            this.runners = { first: this.newRunner(), second: r.first, third: r.second };
        } else {
            this.runners = { first: r.first, second: r.second, third: null };
        }
        const threeOuts = this.outs + (kind === 'popup' ? 1 : 0) >= 3;
        if (this.settings.commentary) Commentary.squeezeFail({ kind, threeOuts });
        if (kind === 'home') {
            // ワンアウトまでの場面なので、ここでスリーアウトにはならない
            this.endPlateAppearance('スクイズ失敗 本塁タッチアウト', {});
        } else {
            this.endPlateAppearance('スクイズ失敗 ダブルプレー', { out: true });
        }
    },

    // あなたのチームの投手交代（おまかせの守りのとき。相手の各打席の始めに一度だけ判定）
    // 相手チームと同じ考え方：最終回以降に1〜3点リードなら守護神、疲れたり打ち込まれたりしたら中継ぎ
    tryAutoPitcherChange(next) {
        if (this.mode !== 'season' || !this.isTop || this.autoChangeChecked || !this.staff) return false;
        this.autoChangeChecked = true;
        const cur = this.pitcher;
        const closer = this.staff[4];
        const free = this.staff.filter(p => !this.usedPitchers.includes(p.id));
        if (!free.length) return false;
        const lead = this.score.home - this.score.away;
        let pick = null, reason = '';
        if (cur !== closer && free.includes(closer) && this.inning >= this.settings.innings && lead >= 1 && lead <= 3) {
            pick = closer; reason = 'save';
        } else if (this.fatigue > 0 || this.runsAllowed >= (cur.id === 0 ? 5 : 3)) {
            reason = this.fatigue > 0 ? 'tired' : 'battered';
            const relievers = free.filter(p => p !== closer);
            const pool = relievers.length ? relievers : free;
            pick = pool[Math.floor(Math.random() * pool.length)];
        }
        if (!pick) return false;

        const count = this.pitchCount, runs = this.runsAllowed, tired = this.fatigue > 0;
        this.pitcher = pick;
        this.pitcherStat('home'); // 登板した投手を成績に入れる
        this.usedPitchers.push(pick.id);
        this.pitchCount = 0;
        this.runsAllowed = 0;
        this.recentPitches = [];
        this.tiredSaid = false;
        this.renderPitchButtons();
        this.state = 'result';
        this.showResult(`投手交代：${cur.name} → ${pick.name}`);
        if (this.settings.commentary) {
            Commentary.pitcherChange({
                from: cur.name, to: pick.name, type: pick.type, role: pick.role,
                count, tired, runs, reason, maxKmh: this.maxKmh(pick),
                best: this.getPitchName(pick.best), last: this.usedPitchers.length >= this.staff.length
            });
        }
        this.updateUI();
        this.later(() => { this.state = 'cpu'; next(); }, 3000);
        return true;
    },

    // 相手の打者の打撃力（代打のときはその選手の値）
    get cpuBatterTeam() {
        const ph = this.cpuPinch;
        const scoring = !!(this.runners.second || this.runners.third);
        if (!ph) {
            // 打順の選手の打撃力
            const bt = this.mode === 'season' && this.isTop ? this.currentBatter : null;
            if (!bt) return this.cpuTeam;
            const bonus = scoring ? bt.clutch : 0;
            return { stats: { batting: { ...this.cpuTeam.stats.batting, contact: bt.contact + bonus, power: bt.power + bonus, eye: bt.eye } } };
        }
        const bonus = scoring ? ph.clutch : 0;
        const b = this.cpuTeam.stats.batting;
        // 巧打者などのミートのうまさ（window）は当たりやすさに足す
        const contact = Math.min(99, ph.contact + bonus + (ph.window - 1) * 40);
        return { stats: { batting: { ...b, contact, power: ph.power + bonus, eye: ph.eye } } };
    },

    // 守備固めで上がった守備力（side: 'home' あなたのチーム / 'away' 相手チーム）
    defBoost(side) {
        const sum = { range: 0, arm: 0, error: 0 };
        ((this.defIn && this.defIn[side]) || []).forEach(p => {
            sum.range += p.d.range; sum.arm += p.d.arm; sum.error += p.d.error;
        });
        return sum;
    },

    // 守備固めの選手のファインプレー（ヒットになるはずの打球をアウトにする）。起きたら true
    tryFinePlay(type) {
        if (this.mode !== 'season') return false;
        const side = this.battingSide === 'home' ? 'away' : 'home'; // 守っている側
        const players = this.defIn[side];
        if (!players.length) return false;
        const range = this.defBoost(side).range;
        if (Math.random() >= range * (type === 'single' ? 0.008 : 0.005)) return false;
        // 長打になりそうな打球は外野手、それ以外は入っている選手のだれか
        const p = (type === 'double' && players.find(x => x.pos === 'センター')) || players[Math.floor(Math.random() * players.length)];
        if (this.settings.commentary) Commentary.finePlay({ name: p.name, pos: p.pos, mine: side === 'home' });
        return true;
    },

    // 守備固めを入れる（players: 入る選手。side: 'home' / 'away'）
    applyDefense(side, players, auto = false) {
        players.forEach(p => { if (!this.defIn[side].includes(p)) this.defIn[side].push(p); });
        const lead = side === 'home' ? this.score.home - this.score.away : this.score.away - this.score.home;
        if (this.settings.commentary) {
            Commentary.defensiveSub({
                mine: side === 'home', team: (side === 'home' ? this.playerTeam : this.cpuTeam).name,
                players: players.map(p => ({ name: p.name, pos: p.pos, type: p.type })), lead, queue: auto
            });
        }
    },

    // 終盤にリードしていれば、自動で守備固め（相手チームと、おまかせの守りのあなたのチーム）
    // 相手：最終回の1つ前の回の裏から、1〜3点リード
    // あなた（おまかせ）：最終回以降の表、1〜3点リード
    tryAutoDefense() {
        if (this.mode !== 'season' || !this.defBench) return null;
        if (!this.isTop) {
            const lead = this.score.away - this.score.home;
            if (this.defIn.away.length || this.inning < this.settings.innings - 1 || lead < 1 || lead > 3) return null;
            this.applyDefense('away', this.defBench.away, true);
            return 'away';
        } else if (this.settings.pitchMode !== 'manual') {
            const lead = this.score.home - this.score.away;
            if (this.defIn.home.length || this.inning < this.settings.innings || lead < 1 || lead > 3) return null;
            this.applyDefense('home', this.defBench.home, true);
            return 'home';
        }
        return null;
    },

    // 守備固めの画面を開く（自分で投げるとき、投球前）
    openDefPanel() {
        if (this.state !== 'aiming' || !this.defBench) return;
        const panel = document.getElementById('defsub-panel');
        const list = document.getElementById('defsub-list');
        if (!panel || !list) return;
        this.state = 'defsub';
        this.updatePickoffButton();
        list.innerHTML = '';
        const cards = [...this.defBench.home.filter(p => !this.defIn.home.includes(p)).map(p => [p]), null];
        const free = this.defBench.home.filter(p => !this.defIn.home.includes(p));
        if (free.length > 1) cards[cards.length - 1] = free;
        cards.filter(Boolean).forEach(group => {
            const card = document.createElement('button');
            card.className = 'pitcher-card';
            const both = group.length > 1;
            card.innerHTML = both
                ? `<div class="pc-head"><span class="pc-name">二人とも入れる</span><span class="pc-type">${group.map(p => p.name).join('・')}</span></div>
                   <div class="pc-desc">内野も外野も固めて、リードを守りに行く</div>`
                : `<div class="pc-head"><span class="pc-name">${group[0].name}</span><span class="pc-type">${group[0].type}</span><span class="pc-tag">${group[0].pos}</span></div>
                   <div class="pc-stats"><span>守備範囲 +${group[0].d.range}</span><span>肩 +${group[0].d.arm}</span><span>確実性 +${group[0].d.error}</span></div>
                   <div class="pc-desc">${group[0].desc}</div>`;
            card.addEventListener('click', (e) => {
                e.stopPropagation();
                this.closeDefPanel();
                this.showResult(`守備固め：${group.map(p => `${p.pos} ${p.name}`).join('、')}`);
                this.applyDefense('home', group);
                this.state = 'aiming';
                this.updatePickoffButton();
            });
            list.appendChild(card);
        });
        panel.classList.remove('hidden');
    },

    closeDefPanel() {
        const panel = document.getElementById('defsub-panel');
        if (panel) panel.classList.add('hidden');
    },

    // 相手チームの代打（相手の攻撃で、各打席の始めに一度だけ判定）
    // 終盤（最終回の2つ前の回から）に3点差以内で、相手がリードされているか同点のとき。
    // 得点圏に走者がいれば4割、いなければ2割で送ってくる
    tryCpuPinch(next) {
        if (this.mode !== 'season' || !this.isTop || this.cpuPinchChecked || !this.cpuBench) return false;
        this.cpuPinchChecked = true;
        const free = this.cpuBench.filter(p => !this.cpuUsedBench.includes(p.id));
        if (!free.length || this.outs >= 3) return false;
        const lead = this.score.away - this.score.home;
        const late = this.inning >= this.settings.innings - 2;
        const scoring = !!(this.runners.second || this.runners.third);
        if (!late || lead > 0 || lead < -3) return false;
        if (Math.random() >= (scoring ? 0.4 : 0.2)) return false;

        // 場面に合う選手を選ぶ（チャンスなら勝負強い選手か切り札、走者なしで負けていれば長距離砲）
        const want = scoring ? ['代打の切り札', '勝負強い'] : lead < 0 ? ['長距離砲', '代打の切り札'] : ['巧打者', '長距離砲'];
        const pick = want.map(t => free.find(p => p.type === t)).find(Boolean) || free[0];
        this.cpuUsedBench.push(pick.id);
        this.cpuPinch = { ...pick, hitsBefore: this.hits.away };
        const prevState = this.state;
        this.state = 'result';
        this.showResult(`${this.cpuTeam.nickname}：代打 ${pick.name}（${pick.type}）`);
        if (this.settings.commentary) {
            const bt = this.currentBatter;
            Commentary.cpuPinchHitter({ team: this.cpuTeam.name, name: pick.name, type: pick.type, scoring, late: this.inning >= this.settings.innings, replaced: bt ? `${bt.slot}番、${bt.name}` : '' });
        }
        this.updateUI();
        this.later(() => { this.state = prevState; next(); }, 3000);
        return true;
    },

    // いまの打者の打撃力（代打のときはその選手の値）
    get batterTeam() {
        const ph = this.pinchHitter;
        const scoring = !!(this.runners.second || this.runners.third);
        if (!ph) {
            // 打順の選手の打撃力
            const bt = this.mode === 'season' && !this.isTop ? this.currentBatter : null;
            if (!bt) return this.playerTeam;
            const bonus = scoring ? bt.clutch : 0;
            return { stats: { batting: { ...this.playerTeam.stats.batting, contact: bt.contact + bonus, power: bt.power + bonus, eye: bt.eye } } };
        }
        const bonus = scoring ? ph.clutch : 0;
        const b = this.playerTeam.stats.batting;
        return { stats: { batting: { ...b, contact: ph.contact + bonus, power: ph.power + bonus, eye: ph.eye } } };
    },

    // 「代打」ボタンを出すか（あなたの攻撃で、打席の始め＝0ボール0ストライクのとき）
    updatePinchButton() {
        const btn = document.getElementById('btn-pinch');
        if (!btn) return;
        const show = this.mode === 'season' && !this.isTop && this.outs < 3 && !this.afterglow
            && ['idle', 'result', 'windup'].includes(this.state)
            && this.balls === 0 && this.strikes === 0 && !this.pinchHitter
            && !!this.bench && this.usedBench.length < this.bench.length;
        btn.classList.toggle('hidden', !show);
    },

    // 代打を選ぶ画面を開く
    openPinchPanel() {
        if (this.mode !== 'season' || this.isTop || this.outs >= 3 || this.pinchHitter || this.balls || this.strikes) return;
        if (!['idle', 'result', 'windup'].includes(this.state)) return;
        const panel = document.getElementById('pinch-panel');
        const list = document.getElementById('pinch-list');
        if (!panel || !list) return;
        this.clearTimers();
        GameEngine.ball.visible = false;
        this.state = 'pinch';
        this.updatePinchButton();
        list.innerHTML = '';
        this.bench.forEach(p => {
            const used = this.usedBench.includes(p.id);
            const card = document.createElement('button');
            card.className = 'pitcher-card' + (used ? ' used' : '');
            card.disabled = used;
            card.innerHTML = `
                <div class="pc-head"><span class="pc-name">${p.name}</span><span class="pc-type">${p.type}</span><span class="pc-tag">${used ? '出場済み' : '控え'}</span></div>
                <div class="pc-stats">
                    <span>ミート <b>${this.grade(p.contact)}</b></span>
                    <span>パワー <b>${this.grade(p.power)}</b></span>
                </div>
                <div class="pc-desc">${p.desc}</div>`;
            if (!used) card.addEventListener('click', (e) => {
                e.stopPropagation();
                this.sendPinchHitter(p);
            });
            list.appendChild(card);
        });
        panel.classList.remove('hidden');
    },

    closePinchPanel() {
        const panel = document.getElementById('pinch-panel');
        if (panel) panel.classList.add('hidden');
    },

    // 代打を出さずに戻る
    cancelPinch() {
        this.closePinchPanel();
        if (this.state !== 'pinch') return;
        this.state = 'idle';
        this.updatePinchButton();
        this.later(() => this.startPitching(true), 600);
    },

    // 代打を送る
    sendPinchHitter(p) {
        if (this.state !== 'pinch' || this.usedBench.includes(p.id)) return;
        this.closePinchPanel();
        this.usedBench.push(p.id);
        this.pinchHitter = { ...p, hitsBefore: this.hits.home };
        const scoring = !!(this.runners.second || this.runners.third);
        const lead = this.score.home - this.score.away;
        const late = this.inning >= this.settings.innings - 1;
        this.showResult(`代打：${p.name}（${p.type}）`);
        if (this.settings.commentary) {
            const bt = this.currentBatter;
            Commentary.pinchHitter({
                replaced: bt ? `${bt.slot}番、${bt.name}` : '',
                name: p.name, type: p.type, scoring, late, close: Math.abs(lead) <= 2, behind: lead < 0,
                last: this.usedBench.length >= this.bench.length
            });
        }
        this.state = 'idle';
        this.updateUI();
        this.later(() => this.startPitching(true), 3200);
    },

    // 相手チームの投手交代（あなたの攻撃で、各打席の始めに一度だけ判定）
    // ・最終回以降、1〜3点リードしていれば守護神
    // ・疲れてきた、または打ち込まれた（先発は5点、中継ぎは3点）ら中継ぎ
    // 交代したら true を返し、見せたあと next() で投球に戻る
    tryCpuPitcherChange(next) {
        if (this.mode !== 'season' || this.isTop || this.cpuChangeChecked || !this.cpuStaff) return false;
        this.cpuChangeChecked = true;
        const cur = this.cpuPitcher;
        const closer = this.cpuStaff[4];
        const free = this.cpuStaff.filter(p => !this.cpuUsed.includes(p.id));
        if (!free.length) return false;
        const lead = this.score.away - this.score.home;
        let pick = null, reason = '';
        if (cur !== closer && free.includes(closer) && this.inning >= this.settings.innings && lead >= 1 && lead <= 3) {
            pick = closer; reason = 'save';
        } else if (this.cpuFatigue > 0 || this.cpuRunsAllowed >= (cur.id === 0 ? 5 : 3)) {
            reason = this.cpuFatigue > 0 ? 'tired' : 'battered';
            const relievers = free.filter(p => p !== closer);
            const pool = relievers.length ? relievers : free;
            pick = pool[Math.floor(Math.random() * pool.length)];
        }
        if (!pick) return false;

        const count = this.cpuPitchCount, runs = this.cpuRunsAllowed;
        this.cpuPitcher = pick;
        this.pitcherStat('away'); // 登板した投手を成績に入れる
        this.cpuUsed.push(pick.id);
        this.cpuPitchCount = 0;
        this.cpuRunsAllowed = 0;
        this.state = 'result';
        this.showResult(`${this.cpuTeam.nickname}：投手交代 ${cur.name} → ${pick.name}`);
        if (this.settings.commentary) {
            Commentary.cpuPitcherChange({
                team: this.cpuTeam.name, from: cur.name, to: pick.name, type: pick.type, reason,
                count, runs, maxKmh: this.maxKmh(pick), best: this.getPitchName(pick.best)
            });
        }
        this.updateUI();
        this.later(() => { this.state = 'idle'; next(); }, 3000);
        return true;
    },

    // 相手チームの盗塁（相手の攻撃で、各打席の始めに一度だけ判定）
    // 一塁走者の二盗（二塁が空いているとき）か、二塁走者の三盗（三塁が空いているとき）
    // 走ったら true を返し、結果を見せたあと next() で打席に戻る
    // 相手の送りバント（打席の最初に一度だけ判定）。一塁か二塁に走者がいて三塁が空き、2アウト未満のとき。起きたら true
    // ノーアウトなら一、二塁30%・一塁25%・二塁15%、ワンアウトなら5%。終盤の2点差以内なら1.5倍。
    // 成功すると走者が1つずつ進み打者はアウト。失敗（約2割、守備がうまいほど増える）すると先の走者が封殺される
    tryCpuBunt() {
        if (this.mode !== 'season' || !this.isTop || this.outs >= 2 || this.cpuBuntChecked) return false;
        this.cpuBuntChecked = true;
        if (this.balls > 0 || this.strikes > 0 || this.cpuPinch) return false; // 代打にはバントさせない
        const r = this.runners;
        if (r.third || (!r.first && !r.second)) return false;
        let chance = this.outs === 1 ? 0.05 : r.first && r.second ? 0.3 : r.first ? 0.25 : 0.15;
        const diff = this.score.home - this.score.away; // あなたから見た点差
        const late = this.inning >= this.settings.innings - 1;
        if (late && Math.abs(diff) <= 2) chance *= 1.5;
        if (Math.random() >= chance) return false;

        const range = this.playerTeam.stats.fielding.range + this.defBoost('home').range;
        const success = Math.random() >= 0.2 + (range - 70) * 0.005;
        this.state = 'result';
        this.pitchCount++;
        AudioSystem.batHit();
        GameEngine.hitBall(0, 'bunt');
        const moved = ['first', 'second'].filter(b => r[b]);
        let forced = null; // 失敗で封殺された塁
        if (success) {
            this.runners = { first: null, second: r.first, third: r.second };
        } else if (r.first) {
            // 先の走者を封殺。打者は一塁に残る
            forced = r.second ? 'third' : 'second';
            this.runners = { first: this.newRunner(), second: r.second ? r.first : null, third: null };
        }
        // 二塁走者だけで失敗したときは小フライで打者がアウト、走者はそのまま
        AudioSystem.out();
        this.crowdReact(success ? 'hit' : 'out');
        // 実況を最後まで聞かせてから次の打者へ（次のプレーの実況で途中で切れないように）
        let wait = 0;
        if (this.settings.commentary) {
            wait = Commentary.cpuBunt({
                team: this.cpuTeam.name, success, moved, forced, outs: this.outs + 1,
                bases: ['first', 'second', 'third'].filter(b => this.runners[b]),
                late: late && Math.abs(diff) <= 1, diff
            });
        }
        const name = `${this.cpuBatterTag}：`;
        const label = success ? `${name}送りバント成功` : forced ? `${name}バント失敗（${forced === 'third' ? '三塁' : '二塁'}封殺）` : `${name}バント失敗（小フライ）`;
        this.endPlateAppearance(label, { out: true, wait });
        return true;
    },

    tryCpuSteal(next) {
        if (this.mode !== 'season' || !this.isTop || this.outs >= 3 || this.cpuStealChecked) return false;
        this.cpuStealChecked = true;
        const r = this.runners;
        const base = r.first && !r.second ? 'first' : r.second && !r.third ? 'second' : null;
        // 俊足のランナーはよく走ってくる
        const speed = base ? this.runnerSpeed(r[base]) : 60;
        const fast = speed >= 80;
        if (!base || Math.random() >= (base === 'first' ? 0.08 : 0.03) * (fast ? 2.5 : 1)) return false;

        const to = base === 'first' ? 'second' : 'third';
        const rname = r[base] && r[base].name ? r[base].name : '';
        const arm = this.playerTeam.stats.fielding.arm + this.defBoost('home').arm;
        const rate = (to === 'third' ? 0.5 : 0.65) + (speed - 70) * 0.012 - (arm - 70) * 0.01;
        const prevState = this.state;
        this.state = 'result';
        if (Math.random() < rate) {
            this.runners[to] = r[base];
            this.runners[base] = null;
            this.showResult(`${this.cpuTeam.nickname}${rname ? ' ' + rname : ''}：盗塁成功`);
            if (this.settings.commentary) Commentary.cpuSteal({ success: true, to, name: rname, fast });
            this.updateUI();
            this.later(() => { this.state = prevState; next(); }, 2200);
            return true;
        }
        this.runners[base] = null;
        this.outs++;
        AudioSystem.out(); this.crowdReact('out');
        const threeOuts = this.outs >= 3;
        const last = this.inning >= this.settings.innings;
        const lead = this.score.home - this.score.away;
        // このスリーアウトで試合が終わる（最終回以降の表にあなたのチームがリード）
        const gameOver = threeOuts && last && lead > 0;
        this.showResult(gameOver ? '盗塁阻止！ 試合終了' : '盗塁阻止！');
        if (this.settings.commentary) {
            Commentary.cpuSteal({
                success: false, to, threeOuts, gameOver, outs: this.outs, name: rname, fast,
                close: last && Math.abs(lead) <= 2, strongArm: arm >= 80,
                pitcher: this.pitcher ? this.pitcher.name : '', quick: Math.random() < 0.4
            });
        }
        this.updateUI();
        if (this.outs >= 3) {
            this.resetCount();
            this.later(() => this.endHalfInning(), 2200);
        } else {
            this.later(() => { this.state = prevState; next(); }, 2200);
        }
        return true;
    },

    // バント（投球中のみ）
    handleBunt() {
        if (this.mode !== 'season' || this.isTop || this.state !== 'pitching' || this.currentPitch.swung) return;
        this.currentPitch.swung = true;
        GameEngine.animations.batter.swinging = true;
        GameEngine.animations.batter.frame = 0;

        if (Math.random() < 0.25) {
            // ファウル（2ストライクからのファウルは三振）
            this.strikes++;
            if (this.strikes >= 3) {
                this.announceStrikeout('bunt');
                this.endPlateAppearance('スリーバント失敗 三振', { out: true });
            } else {
                this.showResult('バントファウル');
                this.announceBunt('foul');
                this.nextPitch();
            }
            return;
        }

        AudioSystem.batHit();
        GameEngine.hitBall(0, 'bunt');

        const r = this.runners;
        const hadRunners = !!(r.first || r.second || r.third);
        const safe = Math.random() < 0.2;

        // ツーアウトで打者が一塁でアウトになればスリーアウト。
        // その間に三塁ランナーがホームを踏んでも得点は認められない
        if (!safe && this.outs >= 2) {
            if (this.settings.commentary) Commentary.bunt({ kind: 'thirdOut', runnerHome: !!r.third });
            this.endPlateAppearance(r.third ? 'バント アウト 得点は認められず' : 'バント アウト', { out: true });
            return;
        }

        // スクイズ失敗（三塁に走者がいてワンアウトまで。バントが転がっても3割は失敗）
        if (!safe && r.third && this.outs < 2 && Math.random() < 0.3) {
            this.squeezeFail(Math.random() < 0.6 ? 'home' : 'popup');
            return;
        }

        // 走者を1つずつ進める
        let runs = 0;
        if (r.third) runs++;
        const moved = ['first', 'second'].filter(b => r[b]); // 送られた走者（実況用）
        this.runners = { first: null, second: r.first, third: r.second };
        this.addRuns('home', runs);

        if (safe) {
            this.hits.home++;
            this.runners.first = this.newRunner();
            this.announceBunt('safety', runs);
            this.endPlateAppearance('セーフティバント成功！', {});
        } else {
            this.announceBunt(hadRunners ? 'sacrifice' : 'out', runs, moved);
            this.endPlateAppearance(runs ? 'スクイズ成功！' : hadRunners ? '送りバント成功' : 'バント アウト', { out: true });
        }
    },

    // ===== 表示 =====

    updateUI() {
        this.updatePinchButton();
        // 相手の攻撃中に塁に走者がいれば、完全試合ではなくなる
        // （タイブレークで置かれた走者は数えない）
        const onBase = (r) => r && !r.tiebreak;
        if (this.isTop && (onBase(this.runners.first) || onBase(this.runners.second) || onBase(this.runners.third))) this.awayReached = true;
        const inningInfo = document.getElementById('inning-display');
        const countInfo = document.getElementById('count-display');
        const outsInfo = document.getElementById('outs-display');

        const modeInfo = document.getElementById('mode-display');
        if (modeInfo) modeInfo.parentElement.classList.toggle('hidden', this.mode === 'season');
        const bases = document.getElementById('bases-display');
        if (bases) bases.style.display = this.mode === 'season' ? '' : 'none';

        if (this.mode === 'practice') {
            const st = this.modeStats;
            if (inningInfo) inningInfo.textContent = '練習モード';
            if (countInfo) countInfo.textContent = `${st.atBats}打数 ${st.hits}安打（${this.formatAverage(st.hits, st.atBats)}）`;
            if (outsInfo) outsInfo.textContent = `本塁打 ${st.hr}`;
            if (modeInfo) modeInfo.textContent = st.lastTiming ? `タイミング：${st.lastTiming}` : 'タイミング：―';
        } else if (this.mode === 'homerun') {
            const st = this.modeStats;
            if (inningInfo) inningInfo.textContent = 'ホームランコンテスト';
            if (countInfo) countInfo.textContent = `ホームラン ${st.hr}本`;
            if (outsInfo) outsInfo.textContent = `残り ${this.HR_CONTEST_OUTS - st.outs} アウト`;
            if (modeInfo) {
                modeInfo.textContent = this.state === 'choosing'
                    ? '球速を選んでください'
                    : `自己ベスト ${this.getHrBest()}本（${this.HR_SPEEDS[this.hrSpeed].label}）`;
            }
        } else {
            if (inningInfo) inningInfo.textContent = `${this.inning}回${this.isTop ? '表' : '裏'}`;
            if (countInfo) countInfo.textContent = `B${this.balls} S${this.strikes}`;
            if (outsInfo) outsInfo.textContent = `${this.outs} OUT`;
        }
        // いまの打者（打順・守備位置・名前・この試合の成績）
        const bd = document.getElementById('batter-display');
        if (bd) {
            const ph = this.isTop ? this.cpuPinch : this.pinchHitter;
            const b = this.mode === 'season' ? this.currentBatter : null;
            bd.parentElement.classList.toggle('hidden', !b || this.state === 'over');
            if (b) {
                // シーズン戦では通算打率も出す
                const avg = this.leagueMode && League.active ? League.seasonAverage(this.isTop ? this.cpuTeam.id : this.playerTeam.id, b.id) : null;
                bd.textContent = ph ? `${b.slot}番 代打 ${ph.name}`
                    : `${b.slot}番 ${b.pos} ${b.name}` + (avg !== null ? ` ${League.formatAvg(avg)}` : '') + (b.pa ? `　${b.ab}打数${b.h}安打` : '');
            }
        }
        const pc = document.getElementById('pitchcount-display');
        if (pc) {
            pc.textContent = !this.isTop && this.cpuPitcher
                ? `相手 ${this.cpuPitcher.name} ${this.cpuPitchCount}球` + (this.cpuFatigue > 0 ? '（疲れ）' : '')
                : (this.pitcher ? `${this.pitcher.name} ` : '') + `${this.pitchCount}球` + (this.fatigue > 0 ? '（疲れ）' : '');
        }

        this.updateScoreboard();
        this.updateBasesVisual();
        GameEngine.syncRunners(this.runners, this.battingTeam);
    },

    updateScoreboard() {
        const awayName = document.getElementById('sb-away');
        const homeName = document.getElementById('sb-home');
        const awayScore = document.getElementById('sb-away-score');
        const homeScore = document.getElementById('sb-home-score');

        if (awayName) awayName.textContent = this.cpuTeam ? this.cpuTeam.nickname : 'VISITORS';
        if (homeName) homeName.textContent = this.playerTeam ? this.playerTeam.nickname : 'HOME';
        if (awayScore) awayScore.textContent = this.score.away;
        if (homeScore) homeScore.textContent = this.score.home;
    },

    updateBasesVisual() {
        ['first', 'second', 'third'].forEach(base => {
            const element = document.getElementById(`base-${base}`);
            if (element) element.classList.toggle('occupied', !!this.runners[base]);
        });
    },

    // メッセージ表示（前のメッセージの消去タイマーは取り消す）
    showResult(message) {
        const messageOverlay = document.getElementById('message-overlay');
        const messageText = document.getElementById('message-text');
        if (!messageOverlay || !messageText) return;

        messageText.textContent = message;
        messageOverlay.classList.remove('hidden');
        clearTimeout(this.messageTimer);
        this.messageTimer = setTimeout(() => messageOverlay.classList.add('hidden'), 1400);
    },

    showScreen(screenId) {
        ScreenManager.showScreen(screenId);
    }
};
