// メインゲームロジック
// 表（away）= CPUチームの攻撃（自動進行）、裏（home）= プレイヤーの攻撃（タップで打つ）
const Game = {
    // 状態: idle, windup, pitching, result, cpu, over
    state: 'idle',
    inning: 1,
    isTop: true,
    outs: 0,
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
        pitchMode: 'manual' // manual: 守備時は自分で投げる / auto: 相手の攻撃をおまかせで進める
    },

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

        const pitchMode = document.getElementById('setting-pitchmode');
        if (pitchMode) {
            pitchMode.value = this.settings.pitchMode;
            pitchMode.addEventListener('change', (e) => {
                this.settings.pitchMode = e.target.value;
                this.saveSettings();
            });
        }

        AudioSystem.setVolume(this.settings.volume);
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
                this.handleSwing();
            });
        }

        document.querySelectorAll('.pitch-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.selectPitchType(btn.dataset.pitch);
                e.stopPropagation();
            });
        });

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

        const btnSteal = document.getElementById('btn-steal');
        const btnBunt = document.getElementById('btn-bunt');
        if (btnSteal) btnSteal.addEventListener('click', () => this.handleSteal());
        if (btnBunt) btnBunt.addEventListener('click', () => this.handleBunt());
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
        if (this.timingRaf) cancelAnimationFrame(this.timingRaf);
        this.timingRaf = null;
    },

    // ゲーム開始（画面を表示してから呼ぶこと。キャンバスの大きさが決まらないため）
    startGame(playerTeam, cpuTeam) {
        this.clearTimers();

        this.playerTeam = playerTeam;
        this.cpuTeam = cpuTeam;
        this.state = 'idle';
        this.inning = 1;
        this.isTop = true;
        this.outs = 0;
        this.balls = 0;
        this.strikes = 0;
        this.score = { away: 0, home: 0 };
        this.hits = { away: 0, home: 0 };
        this.errors = { away: 0, home: 0 };
        this.runners = { first: null, second: null, third: null };
        this.pitchCount = 0;
        this.recentPitches = [];
        this.pitchType = 'fastball';
        this.highlightPitchType();

        GameEngine.init();
        GameEngine.resize();
        GameEngine.initPlayers(playerTeam, cpuTeam);
        GameEngine.start();

        this.updateUI();
        this.startHalfInning();
    },

    // 試合を止める（タイトルへ戻るときなど）
    stopGame() {
        this.clearTimers();
        this.state = 'over';
        GameEngine.stop();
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
        this.outs = 0;
        this.resetCount();
        this.runners = { first: null, second: null, third: null };
        GameEngine.resetFielders();
        this.updateUI();

        if (this.isTop && this.settings.pitchMode === 'manual') {
            this.state = 'result';
            this.setControls('pitching');
            this.showResult(`${this.inning}回表 守備（あなたが投げます）`);
            this.later(() => this.readyToPitch(), 1600);
        } else if (this.isTop) {
            this.state = 'cpu';
            this.setControls('cpu');
            this.showResult(`${this.inning}回表 ${this.cpuTeam.nickname}の攻撃`);
            this.later(() => this.cpuAtBat(), 1600);
        } else {
            this.state = 'idle';
            this.setControls('batting');
            this.showResult(`${this.inning}回裏 あなたの攻撃`);
            this.later(() => this.startPitching(), 1600);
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
        const pc = document.getElementById('pitchcount-display');
        if (pc) pc.parentElement.classList.toggle('hidden', mode !== 'pitching');
        if (hint) {
            hint.textContent = mode === 'batting'
                ? '球がホームに来た瞬間にタップでスイング！'
                : '相手の攻撃中…';
        }
    },

    resetCount() {
        this.balls = 0;
        this.strikes = 0;
    },

    // ===== プレイヤーの打撃 =====

    // 投球開始（ワインドアップ）
    startPitching() {
        if (this.isTop || this.state === 'over') return;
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
        const types = ['fastball', 'curve', 'slider', 'changeup'];
        const type = types[Math.floor(Math.random() * types.length)];
        const speedFactor = type === 'fastball' ? 0.9 : type === 'changeup' ? 1.2 : 1.05;
        const duration = d.pitchMs * speedFactor * (0.95 + Math.random() * 0.1);
        const isStrike = Math.random() < d.strikeRate;
        const kmh = Math.round((type === 'fastball' ? 140 : 120) + Math.random() * 15);

        this.currentPitch = { type, duration, isStrike, kmh, start: performance.now(), swung: false };

        // 球をマウンドからホームへ
        const start = GameEngine.basePositions.mound;
        const home = GameEngine.basePositions.home;
        const offsetX = isStrike ? (Math.random() - 0.5) * 0.03 : (Math.random() < 0.5 ? -1 : 1) * (0.04 + Math.random() * 0.03);
        GameEngine.throwPitch(start, { x: home.x + offsetX, y: home.y }, duration);

        this.runTimingBar();

        // 見逃した場合の判定（ボールがホームを通過した少し後）
        this.later(() => this.judgeTakenPitch(), duration + 250);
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
        const gap = Math.abs(progress - 1) / this.diff.window;

        let quality;
        if (gap < 0.06) quality = 1.5;       // ジャスト
        else if (gap < 0.13) quality = 1.2;  // まずまず
        else if (gap < 0.22) quality = 0.8;  // 当てただけ
        else quality = 0;                    // 空振り

        // ボール球は芯でとらえにくい
        if (!this.currentPitch.isStrike && quality > 0) {
            quality = Math.random() < 0.4 ? 0 : Math.max(0.8, quality - 0.3);
        }

        this.swingQuality = quality;
        GameEngine.animations.batter.swinging = true;
        GameEngine.animations.batter.frame = 0;

        if (quality === 0) {
            this.strikes++;
            AudioSystem.strike();
            this.later(() => { GameEngine.ball.visible = false; }, 300);
            if (this.strikes >= 3) {
                AudioSystem.strikeout();
                this.endPlateAppearance('空振り三振！', { out: true });
            } else {
                this.showResult('空振り');
                this.nextPitch();
            }
            return;
        }

        AudioSystem.batHit();
        const result = this.simulateContact(quality);
        this.processHitResult(result);
    },

    // 打球の結果を決める
    simulateContact(quality, team = this.playerTeam) {
        const directions = [-35, -18, 0, 18, 35];
        const direction = directions[Math.floor(Math.random() * directions.length)];
        const power = team.stats.batting.power;
        const contact = team.stats.batting.contact;

        const foulRate = quality >= 1.5 ? 0.12 : quality >= 1.2 ? 0.25 : 0.4;
        if (Math.random() < foulRate) {
            return { type: 'foul', direction };
        }

        // 当たりの質ごとの出現率（残りはアウト）
        const table = quality >= 1.5
            ? { hr: 0.16, triple: 0.04, double: 0.18, single: 0.3 }
            : quality >= 1.2
                ? { hr: 0.05, triple: 0.02, double: 0.12, single: 0.3 }
                : { hr: 0, triple: 0, double: 0.04, single: 0.2 };

        table.hr *= power / 75;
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
        switch (result.type) {
            case 'foul':
                if (this.strikes < 2) this.strikes++;
                this.showResult('ファウル');
                this.nextPitch();
                return;
            case 'hr':
                AudioSystem.homeRun();
                this.hits[side]++;
                this.advanceRunners(side, 4);
                this.endPlateAppearance('ホームラン！', {});
                return;
            case 'triple':
                this.hits[side]++;
                this.advanceRunners(side, 3);
                this.endPlateAppearance('三塁打！', {});
                return;
            case 'double':
                this.hits[side]++;
                this.advanceRunners(side, 2);
                this.endPlateAppearance('二塁打！', {});
                return;
            case 'single':
                this.hits[side]++;
                this.advanceRunners(side, 1);
                this.endPlateAppearance('ヒット！', {});
                return;
            case 'groundout':
                AudioSystem.out();
                this.endPlateAppearance('内野ゴロ アウト', { out: true });
                return;
            default:
                AudioSystem.catchBall();
                this.endPlateAppearance('フライ アウト', { out: true });
        }
    },

    // 打席終了。アウト追加、イニング・試合終了の判定、次の打者へ
    endPlateAppearance(message, { out }) {
        this.state = 'result';
        if (out) this.outs++;
        this.resetCount();
        this.showResult(message);
        this.updateUI();

        if (this.checkWalkOff()) return;

        const delay = this.isTop ? 1300 : 2000;
        this.later(() => {
            if (this.outs >= 3) {
                this.endHalfInning();
            } else if (this.isTop && this.settings.pitchMode === 'manual') {
                this.readyToPitch();
            } else if (this.isTop) {
                this.cpuAtBat();
            } else {
                this.startPitching();
            }
        }, delay);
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
        else next[order[bases - 1]] = { name: 'Batter' };

        this.runners = next;
        this.addRuns(side, runs);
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
        this.runners.first = { name: 'Batter' };
        this.addRuns(side, runs);
    },

    addRuns(side, runs) {
        if (runs <= 0) return;
        this.score[side] += runs;
        AudioSystem.score();
    },

    // サヨナラ判定（最終回以降の裏に勝ち越したら即終了）
    checkWalkOff() {
        if (!this.isTop && this.inning >= this.settings.innings && this.score.home > this.score.away) {
            this.state = 'over';
            this.later(() => this.endGame(true), 1800);
            return true;
        }
        return false;
    },

    // ===== 投球モード（守備時に自分で投げる） =====

    // 投球の準備（球種とコースの選択待ち）
    readyToPitch() {
        if (this.state === 'over') return;
        this.state = 'aiming';
        GameEngine.resetFielders();
        this.updateUI();
        const hint = document.querySelector('#pitching-controls .control-hint');
        if (hint) hint.textContent = `${this.getPitchName(this.pitchType)}：コースをタップして投球`;
    },

    // 疲れ（投球数がスタミナを超えると制球と球威が落ちる）
    get fatigue() {
        const endurance = this.playerTeam.stats.pitching.endurance;
        return Math.max(0, (this.pitchCount - endurance) / 60);
    },

    // 球種ごとの性質
    pitchProfile(type) {
        const p = this.playerTeam.stats.pitching;
        const base = {
            fastball: { kmh: 128 + p.velocity * 0.28, breakX: 0,     error: 1.0, fool: 0 },
            curve:    { kmh: 100 + p.velocity * 0.2,  breakX: -0.05, error: 1.3, fool: 0.12 },
            slider:   { kmh: 112 + p.velocity * 0.24, breakX: 0.04,  error: 1.15, fool: 0.1 },
            changeup: { kmh: 108 + p.velocity * 0.22, breakX: 0.015, error: 1.1, fool: 0.08 }
        }[type] || { kmh: 140, breakX: 0, error: 1, fool: 0 };
        return { ...base, kmh: Math.round(base.kmh - this.fatigue * 8 + (Math.random() * 4 - 2)) };
    },

    // 投球（x, y: -2〜2 のコース。|x|,|y| ≦ 1 のマスがストライクゾーン）
    userPitch(aimX, aimY) {
        if (!this.isTop || this.state !== 'aiming') return;
        this.state = 'userpitch';

        const type = this.pitchType;
        const prof = this.pitchProfile(type);
        const control = this.playerTeam.stats.pitching.control;

        // 制球のブレ（コントロールが低い・疲れているほど大きい）
        const sigma = (0.22 + (85 - control) * 0.012 + this.fatigue * 0.5) * prof.error;
        const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.4;
        const x = aimX + gauss() * sigma;
        const y = aimY + gauss() * sigma;
        const isStrike = Math.abs(x) <= 1.5 && Math.abs(y) <= 1.5;

        this.pitchCount++;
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
        const bat = this.cpuTeam.stats.batting;
        const pit = this.playerTeam.stats.pitching;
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
                AudioSystem.strikeout();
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
        this.processHitResult(this.simulateContact(quality, this.cpuTeam));
    },

    // ストライク/ボールの判定（見逃し時）
    callPitch(isStrike) {
        const kmh = this.currentPitch.kmh;
        if (isStrike) {
            this.strikes++;
            AudioSystem.strike();
            if (this.strikes >= 3) {
                AudioSystem.strikeout();
                this.endPlateAppearance('見逃し三振！', { out: true });
            } else {
                this.showResult(`ストライク（${kmh}km/h）`);
                this.nextPitch();
            }
        } else {
            this.balls++;
            AudioSystem.ball();
            if (this.balls >= 4) {
                this.forceAdvance(this.battingSide);
                this.endPlateAppearance('フォアボール', {});
            } else {
                this.showResult(`ボール（${kmh}km/h）`);
                this.nextPitch();
            }
        }
    },

    // ===== CPUの攻撃（自動進行） =====

    cpuAtBat() {
        if (this.state === 'over') return;
        this.state = 'cpu';

        const bat = this.cpuTeam.stats.batting;
        const k = this.diff.cpuPower;
        const p = {
            walk: 0.08 * (bat.eye / 75),
            hr: 0.035 * (bat.power / 75) * k,
            triple: 0.008 * k,
            double: 0.05 * k,
            single: 0.15 * (bat.contact / 75) * k,
            strikeout: 0.2
        };

        const side = 'away';
        let r = Math.random();
        const pick = (key) => { if (r < p[key]) return true; r -= p[key]; return false; };
        const name = this.cpuTeam.nickname;

        if (pick('walk')) {
            this.forceAdvance(side);
            this.endPlateAppearance(`${name}：フォアボール`, {});
        } else if (pick('hr')) {
            this.hits[side]++;
            this.advanceRunners(side, 4);
            AudioSystem.homeRun();
            this.endPlateAppearance(`${name}：ホームラン`, {});
        } else if (pick('triple')) {
            this.hits[side]++;
            this.advanceRunners(side, 3);
            this.endPlateAppearance(`${name}：三塁打`, {});
        } else if (pick('double')) {
            this.hits[side]++;
            this.advanceRunners(side, 2);
            this.endPlateAppearance(`${name}：二塁打`, {});
        } else if (pick('single')) {
            this.hits[side]++;
            this.advanceRunners(side, 1);
            this.endPlateAppearance(`${name}：ヒット`, {});
        } else if (pick('strikeout')) {
            AudioSystem.strikeout();
            this.endPlateAppearance(`${name}：三振`, { out: true });
        } else {
            AudioSystem.out();
            this.endPlateAppearance(`${name}：凡打`, { out: true });
        }
    },

    // ===== イニング・試合の進行 =====

    endHalfInning() {
        const last = this.settings.innings;

        if (this.isTop) {
            // 最終回の表が終わってホームがリードしていれば裏は行わない
            if (this.inning >= last && this.score.home > this.score.away) {
                this.endGame(false);
                return;
            }
            this.isTop = false;
        } else {
            if (this.inning >= last) {
                this.endGame(false);
                return;
            }
            this.isTop = true;
            this.inning++;
        }

        this.showResult('チェンジ');
        this.later(() => this.startHalfInning(), 1500);
    },

    // ゲーム終了
    endGame(walkOff) {
        this.clearTimers();
        this.state = 'over';
        GameEngine.stop();
        this.showScreen('screen-result');

        const resultTitle = document.getElementById('result-title');
        const resultScore = document.getElementById('result-score');
        const resultStats = document.getElementById('result-stats');

        if (resultTitle) {
            if (this.score.home > this.score.away) {
                resultTitle.textContent = walkOff ? 'サヨナラ勝ち！' : '勝利！';
            } else if (this.score.home < this.score.away) {
                resultTitle.textContent = '敗戦…';
            } else {
                resultTitle.textContent = '引き分け';
            }
        }

        if (resultScore) {
            resultScore.textContent = `${this.cpuTeam.nickname} ${this.score.away} - ${this.score.home} ${this.playerTeam.nickname}`;
        }

        if (resultStats) {
            resultStats.innerHTML = `
                <div class="stat-row">
                    <span>${this.playerTeam.nickname} 安打: ${this.hits.home}</span>
                    <span>${this.cpuTeam.nickname} 安打: ${this.hits.away}</span>
                </div>
            `;
        }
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
        if (this.isTop || this.outs >= 3 || !['idle', 'result', 'windup'].includes(this.state)) return;

        const candidates = ['third', 'second', 'first'];
        const nextOf = { first: 'second', second: 'third', third: 'home' };
        const base = candidates.find(b => this.runners[b] && (nextOf[b] === 'home' || !this.runners[nextOf[b]]));

        if (!base) {
            this.showResult('盗塁できる走者がいません');
            return;
        }

        const speed = this.playerTeam.stats.fielding.range;
        const successRate = (base === 'third' ? 0.25 : 0.55) + (speed - 70) * 0.01;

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
            this.updateUI();
            this.checkWalkOff();
        } else {
            this.runners[base] = null;
            this.outs++;
            this.showResult('盗塁失敗…');
            this.updateUI();
            if (this.outs >= 3) {
                this.clearTimers();
                this.state = 'result';
                this.resetCount();
                this.later(() => this.endHalfInning(), 1500);
            }
        }
    },

    // バント（投球中のみ）
    handleBunt() {
        if (this.isTop || this.state !== 'pitching' || this.currentPitch.swung) return;
        this.currentPitch.swung = true;
        GameEngine.animations.batter.swinging = true;
        GameEngine.animations.batter.frame = 0;

        if (Math.random() < 0.25) {
            // ファウル（2ストライクからのファウルは三振）
            this.strikes++;
            if (this.strikes >= 3) {
                this.endPlateAppearance('スリーバント失敗 三振', { out: true });
            } else {
                this.showResult('バントファウル');
                this.nextPitch();
            }
            return;
        }

        AudioSystem.batHit();
        GameEngine.hitBall(0, 'bunt');

        // 走者を1つずつ進める
        let runs = 0;
        const r = this.runners;
        if (r.third) runs++;
        this.runners = { first: null, second: r.first, third: r.second };
        this.addRuns('home', runs);

        if (Math.random() < 0.2) {
            this.hits.home++;
            this.runners.first = { name: 'Batter' };
            this.endPlateAppearance('セーフティバント成功！', {});
        } else {
            this.endPlateAppearance('送りバント成功', { out: true });
        }
    },

    // ===== 表示 =====

    updateUI() {
        const inningInfo = document.getElementById('inning-display');
        const countInfo = document.getElementById('count-display');
        const outsInfo = document.getElementById('outs-display');

        if (inningInfo) inningInfo.textContent = `${this.inning}回${this.isTop ? '表' : '裏'}`;
        if (countInfo) countInfo.textContent = `B${this.balls} S${this.strikes}`;
        if (outsInfo) outsInfo.textContent = `${this.outs} OUT`;
        const pc = document.getElementById('pitchcount-display');
        if (pc) pc.textContent = `投球数 ${this.pitchCount}` + (this.fatigue > 0 ? '（疲れ）' : '');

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
