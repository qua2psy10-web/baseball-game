// ゲームエンジン - 選手が実際に動く本格的な野球ゲーム
const GameEngine = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    animationId: null,
    fieldTop: 0,
    fieldH: 0,
    lastTime: 0,
    deltaTime: 0,

    // 野手の配置（正規化座標 0-1）
    fieldPositions: {
        'P': { x: 0.5, y: 0.45 },
        'C': { x: 0.5, y: 0.83 },
        '1B': { x: 0.72, y: 0.46 },
        '2B': { x: 0.62, y: 0.33 },
        '3B': { x: 0.28, y: 0.46 },
        'SS': { x: 0.38, y: 0.33 },
        'LF': { x: 0.15, y: 0.2 },
        'CF': { x: 0.5, y: 0.12 },
        'RF': { x: 0.85, y: 0.2 }
    },

    // 塁の位置（内野の土のひし形と合わせる）
    basePositions: {
        first: { x: 0.75, y: 0.5 },
        second: { x: 0.5, y: 0.22 },
        third: { x: 0.25, y: 0.5 },
        home: { x: 0.5, y: 0.78 },
        mound: { x: 0.5, y: 0.45 }
    },

    initialized: false,

    // 球の状態
    ball: {
        x: 0.5,
        y: 0.42,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        visible: false,
        trail: []
    },

    // 選手の状態
    players: {},

    // 走者
    runners: {},

    // アニメーション状態
    animations: {
        pitcher: { phase: 'idle', frame: 0, windup: false },
        batter: { phase: 'idle', frame: 0, swinging: false },
        fielders: {}
    },

    // 初期化
    init() {
        // 2回目以降の試合でリスナーが重複登録されないようにする
        if (this.initialized) return;
        this.canvas = document.getElementById('game-canvas');
        if (!this.canvas) return;

        this.ctx = this.canvas.getContext('2d');
        this.initialized = true;
        this.resize();

        window.addEventListener('resize', () => this.resize());
    },

    // キャンバスリサイズ
    resize() {
        const container = document.getElementById('game-container');
        if (!container) return;

        const rect = container.getBoundingClientRect();
        // 画面が非表示（display:none）だと大きさが0になる。その場合は何もしない
        if (rect.width === 0 || rect.height === 0) return;
        const dpr = window.devicePixelRatio || 1;

        this.canvas.width = Math.round(rect.width * dpr);
        this.canvas.height = Math.round(rect.height * dpr);
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = rect.height + 'px';

        // scale は累積するので setTransform で毎回リセットする
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        this.width = rect.width;
        this.height = rect.height;
    },

    // 選手を初期化
    initPlayers(playerTeam, cpuTeam) {
        this.players = {};
        this.runners = {};

        this.playerTeam = playerTeam;
        this.cpuTeam = cpuTeam;
        this.ball.visible = false;
        this.ball.trail = [];

        // 守備側の選手（CPU）
        const positions = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
        positions.forEach(pos => {
            const p = this.fieldPositions[pos];
            this.players[pos] = {
                x: p.x,
                y: p.y,
                targetX: p.x,
                targetY: p.y,
                team: 'away',
                color: cpuTeam ? cpuTeam.color : '#003087',
                speed: 0.35
            };
        });

        // 打者
        this.players['BATTER'] = {
            x: 0.46,
            y: 0.79,
            targetX: 0.46,
            targetY: 0.79,
            team: 'home',
            color: playerTeam ? playerTeam.color : '#fd5a1d',
            speed: 0.2
        };
    },

    // 走者を設置
    setRunner(base, player) {
        if (!this.runners[base]) {
            this.runners[base] = {
                x: this.basePositions[base].x,
                y: this.basePositions[base].y,
                targetX: this.basePositions[base].x,
                targetY: this.basePositions[base].y,
                team: 'home',
                color: this.players['BATTER'] ? this.players['BATTER'].color : '#fd5a1d',
                speed: 0.18
            };
        }
    },

    // 走者を削除
    removeRunner(base) {
        if (this.runners[base]) {
            delete this.runners[base];
        }
    },

    // 走者を移動
    moveRunner(base, targetBase) {
        if (!this.runners[base]) return;

        const target = this.basePositions[targetBase];
        this.runners[base].targetX = target.x;
        this.runners[base].targetY = target.y;
    },

    // 守備位置を初期位置に戻す
    resetFielders() {
        for (const pos in this.fieldPositions) {
            if (!this.players[pos]) continue;
            this.players[pos].targetX = this.fieldPositions[pos].x;
            this.players[pos].targetY = this.fieldPositions[pos].y;
        }
    },

    // ゲーム側の走者情報を画面の走者に反映する
    syncRunners(runners, battingTeam) {
        const color = battingTeam ? battingTeam.color : '#fd5a1d';
        ['first', 'second', 'third'].forEach(base => {
            if (runners[base]) {
                if (!this.runners[base]) {
                    // 前の塁から走ってくるように見せる
                    const from = { first: 'home', second: 'first', third: 'second' }[base];
                    this.runners[base] = {
                        x: this.basePositions[from].x,
                        y: this.basePositions[from].y,
                        speed: 0.4
                    };
                }
                this.runners[base].targetX = this.basePositions[base].x;
                this.runners[base].targetY = this.basePositions[base].y;
                this.runners[base].color = color;
            } else {
                delete this.runners[base];
            }
        });
        // 打席の打者も攻撃側の色にする
        if (this.players['BATTER']) this.players['BATTER'].color = color;
        // 守備側の色
        const fieldColor = battingTeam === this.cpuTeam
            ? (this.playerTeam ? this.playerTeam.color : '#fd5a1d')
            : (this.cpuTeam ? this.cpuTeam.color : '#003087');
        for (const pos in this.fieldPositions) {
            if (this.players[pos]) this.players[pos].color = fieldColor;
        }
    },

    // ゲーム開始（ループが二重に動かないよう先に止める）
    start() {
        this.stop();
        this.resize();
        this.lastTime = performance.now();
        this.animationId = requestAnimationFrame((t) => this.gameLoop(t));
    },

    // ゲーム停止
    stop() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    },

    // ゲームループ
    gameLoop(currentTime) {
        // タブ切り替え後などで大きく時間が飛んだときの暴走を防ぐ
        this.deltaTime = Math.min(50, Math.max(0, currentTime - this.lastTime));
        this.lastTime = currentTime;

        this.update(this.deltaTime);
        this.render();

        this.animationId = requestAnimationFrame((t) => this.gameLoop(t));
    },

    // 更新
    update(deltaTime) {
        this.updatePlayers(deltaTime);
        this.updateBall(deltaTime);
        this.updateTrotters(deltaTime);
        this.updateAnimations(deltaTime);
        this.updateFireworks(deltaTime);
    },

    // ===== 花火（ホームランの演出） =====
    // 座標はキャンバス全体に対する割合（0〜1）

    rockets: [],      // 打ち上げ中の玉
    sparks: [],       // はじけた火花
    pendingRockets: [],
    onFireworkBurst: null, // はじけた瞬間に呼ぶ（音を鳴らすため）

    FIREWORK_COLORS: ['#ff4d4d', '#ffd23f', '#4dd2ff', '#7dff6a', '#ff7dff', '#ffffff', '#ff9f1c'],

    // サヨナラ用の大きな打ち上げ
    // 1. 左右から交互に連発 → 2. 2発ずつ同時に → 3. 最後に大玉を横一列に一斉に
    // 打ち上げが終わるまでの時間（ミリ秒）を返す
    launchFinale({ alternating = 10, pairs = 4, bigs = 5 } = {}) {
        const now = performance.now();
        const color = () => this.FIREWORK_COLORS[Math.floor(Math.random() * this.FIREWORK_COLORS.length)];
        const push = (at, x, peakY, big) => this.pendingRockets.push({ at: now + at, x, peakY, color: color(), big });
        let t = 0;
        // 1. 左右から交互に
        for (let i = 0; i < alternating; i++, t += 260) {
            const left = i % 2 === 0;
            push(t, left ? 0.15 + Math.random() * 0.25 : 0.6 + Math.random() * 0.25, 0.14 + Math.random() * 0.22, false);
        }
        t += 200;
        // 2. 2発ずつ同時に
        for (let i = 0; i < pairs; i++, t += 450) {
            push(t, 0.2 + Math.random() * 0.2, 0.12 + Math.random() * 0.2, false);
            push(t + 40, 0.6 + Math.random() * 0.2, 0.12 + Math.random() * 0.2, false);
        }
        t += 300;
        // 3. 大玉を横一列で
        for (let i = 0; i < bigs; i++) {
            push(t + i * 90, bigs > 1 ? 0.12 + i * (0.76 / (bigs - 1)) : 0.5, 0.12 + Math.random() * 0.1, true);
        }
        return t + bigs * 90;
    },

    // サヨナラ満塁ホームラン用（23発、約8秒）
    launchGrandFinale() {
        return this.launchFinale({ alternating: 10, pairs: 4, bigs: 5 });
    },

    // 逆転サヨナラ用（18発、約7秒）
    launchComebackFireworks() {
        return this.launchFinale({ alternating: 8, pairs: 3, bigs: 4 });
    },

    // サヨナラホームラン用（13発、約6秒）
    launchWalkOffFireworks() {
        return this.launchFinale({ alternating: 6, pairs: 2, bigs: 3 });
    },

    // count 発を少しずつずらして打ち上げる
    launchFireworks(count = 5) {
        const now = performance.now();
        for (let i = 0; i < count; i++) {
            this.pendingRockets.push({
                at: now + i * 380 + Math.random() * 200,
                x: 0.2 + Math.random() * 0.65,
                peakY: 0.14 + Math.random() * 0.22,
                color: this.FIREWORK_COLORS[Math.floor(Math.random() * this.FIREWORK_COLORS.length)],
                big: i === count - 1 // 最後の1発は大きく
            });
        }
    },

    updateFireworks(deltaTime) {
        const dt = deltaTime / 1000;
        const now = performance.now();

        // 時間が来た玉を打ち上げる
        this.pendingRockets = this.pendingRockets.filter(r => {
            if (now < r.at) return true;
            this.rockets.push({ x: r.x, y: 0.75, vy: -(0.75 - r.peakY) / 0.7, peakY: r.peakY, color: r.color, big: r.big, trail: [] });
            return false;
        });

        // 上昇
        this.rockets = this.rockets.filter(r => {
            r.y += r.vy * dt;
            r.x += Math.sin(now / 90 + r.peakY * 50) * 0.0006; // 少し揺れる
            r.trail.push({ x: r.x, y: r.y });
            if (r.trail.length > 10) r.trail.shift();
            if (r.y > r.peakY) return true;
            this.burst(r);
            return false;
        });

        // 火花（重力と空気抵抗で落ちながら消える）
        const drag = Math.pow(0.35, dt);
        this.sparks = this.sparks.filter(p => {
            p.vx *= drag;
            p.vy = p.vy * drag + 0.12 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt / p.maxLife;
            return p.life > 0;
        });
    },

    burst(r) {
        const n = r.big ? 110 : 70;
        const speed = r.big ? 0.42 : 0.32;
        // 2色目を混ぜる
        const second = this.FIREWORK_COLORS[Math.floor(Math.random() * this.FIREWORK_COLORS.length)];
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.1;
            const v = speed * (0.75 + Math.random() * 0.25);
            this.sparks.push({
                x: r.x, y: r.y,
                vx: Math.cos(a) * v * (this.height / Math.max(1, this.width)),
                vy: Math.sin(a) * v,
                color: Math.random() < 0.75 ? r.color : second,
                life: 1,
                maxLife: 1.2 + Math.random() * 0.6
            });
        }
        if (this.onFireworkBurst) this.onFireworkBurst(r.big);
    },

    drawFireworks() {
        // 夜空の暗さ：花火が上がっている間はだんだん暗く、終わると明るく戻す
        const active = this.rockets.length || this.sparks.length || this.pendingRockets.length;
        const target = active ? 0.62 : 0;
        this.nightLevel = (this.nightLevel || 0) + (target - (this.nightLevel || 0)) * 0.06;
        if (this.nightLevel < 0.01 && !active) return;

        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        ctx.save();
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, `rgba(5, 8, 30, ${this.nightLevel})`);
        sky.addColorStop(1, `rgba(5, 8, 30, ${this.nightLevel * 0.55})`);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'lighter';

        for (const r of this.rockets) {
            ctx.strokeStyle = 'rgba(255, 220, 150, 0.6)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            r.trail.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)));
            ctx.stroke();
        }

        for (const p of this.sparks) {
            const a = Math.max(0, p.life);
            const x = p.x * w;
            const y = p.y * h;
            // ぼんやりした光の輪
            ctx.globalAlpha = a * 0.25;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(x, y, 4 + a * 5, 0, Math.PI * 2);
            ctx.fill();
            // 芯
            ctx.globalAlpha = a;
            ctx.beginPath();
            ctx.arc(x, y, 1.5 + a * 2.2, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    },

    clearFireworks() {
        this.nightLevel = 0;
        this.rockets = [];
        this.sparks = [];
        this.pendingRockets = [];
    },

    // 選手 updating
    updatePlayers(deltaTime) {
        // 野手を更新
        for (const pos in this.players) {
            if (pos === 'BATTER') continue;

            const player = this.players[pos];
            const dx = player.targetX - player.x;
            const dy = player.targetY - player.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist > 0.01) {
                const speed = player.speed * (deltaTime / 1000);
                player.x += (dx / dist) * speed;
                player.y += (dy / dist) * speed;
            }
        }

        // 走者を更新
        for (const base in this.runners) {
            const runner = this.runners[base];
            if (!runner) continue;

            const dx = runner.targetX - runner.x;
            const dy = runner.targetY - runner.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist > 0.01) {
                const speed = runner.speed * (deltaTime / 1000);
                runner.x += (dx / dist) * speed;
                runner.y += (dy / dist) * speed;
            }
        }
    },

    // 球の更新
    updateBall(deltaTime) {
        if (!this.ball.visible) return;

        // 投球中は直線補間で確実にホームへ届ける
        if (this.ball.pitch) {
            const pt = this.ball.pitch;
            const t = (performance.now() - pt.start) / pt.duration;
            // 変化球は終盤に曲がる（最初は曲がる分だけ外を向いて飛ぶ）
            const bx = pt.breakX || 0;
            this.ball.x = pt.from.x + (pt.to.x - bx - pt.from.x) * t + bx * t * t * t;
            this.ball.y = pt.from.y + (pt.to.y - pt.from.y) * t;
            this.ball.z = 0;
            if (t > 1.4) {
                this.ball.pitch = null;
                this.ball.visible = false;
            }
            this.ball.trail.push({ x: this.ball.x, y: this.ball.y, z: this.ball.z });
            if (this.ball.trail.length > 8) this.ball.trail.shift();
            return;
        }

        // ホームランの打球はスローモーション
        const dt = deltaTime * (this.ball.slow || 1);
        this.ball.x += this.ball.vx * (dt / 1000);
        this.ball.y += this.ball.vy * (dt / 1000);
        this.ball.z += this.ball.vz * (dt / 1000);

        // 重力
        this.ball.vz -= 9.8 * (dt / 1000) * 0.5;

        // 地面に達したら転がって減速
        if (this.ball.z < 0) {
            this.ball.z = 0;
            this.ball.vz = 0;
            this.ball.vx *= 0.97;
            this.ball.vy *= 0.97;
        }

        // 画面外に出たら非表示
        if (this.ball.x < -0.2 || this.ball.x > 1.2 || this.ball.y < -0.3 || this.ball.y > 1.2) {
            this.ball.visible = false;
        }

        // 軌跡を記録
        this.ball.trail.push({ x: this.ball.x, y: this.ball.y, z: this.ball.z });
        if (this.ball.trail.length > (this.ball.slow ? 45 : 20)) {
            this.ball.trail.shift();
        }
    },

    // アニメーション更新
    updateAnimations(deltaTime) {
        if (this.animations.pitcher.windup) {
            this.animations.pitcher.frame += deltaTime / 100;
            if (this.animations.pitcher.frame > 10) {
                this.animations.pitcher.windup = false;
                this.animations.pitcher.frame = 0;
            }
        }

        if (this.animations.batter.swinging) {
            this.animations.batter.frame += deltaTime / 50;
            if (this.animations.batter.frame > 10) {
                this.animations.batter.swinging = false;
                this.animations.batter.frame = 0;
            }
        }
    },

    // 描画
    render() {
        const ctx = this.ctx;
        if (!ctx || this.width === 0) return;
        this.updateFieldArea();
        const w = this.width;
        const h = this.fieldH;

        // 芝生（キャンバス全体）
        ctx.fillStyle = '#2d5a27';
        ctx.fillRect(0, 0, w, this.height);

        // 芝生のストライプ
        ctx.fillStyle = '#264d22';
        const stripe = this.height / 14;
        for (let i = 0; i < 14; i += 2) {
            ctx.fillRect(0, i * stripe, w, stripe);
        }

        // ここから先はグラウンド領域（スコアボードと操作パネルの間）に描く
        ctx.save();
        ctx.translate(0, this.fieldTop);

        // 内野の土
        ctx.fillStyle = '#8b4513';
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.17);
        ctx.lineTo(w * 0.81, h * 0.5);
        ctx.lineTo(w * 0.5, h * 0.84);
        ctx.lineTo(w * 0.19, h * 0.5);
        ctx.closePath();
        ctx.fill();

        // 内野芝生
        ctx.fillStyle = '#2d5a27';
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.26);
        ctx.lineTo(w * 0.71, h * 0.5);
        ctx.lineTo(w * 0.5, h * 0.74);
        ctx.lineTo(w * 0.29, h * 0.5);
        ctx.closePath();
        ctx.fill();

        // ファウルライン
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(this.basePositions.home.x * w, this.basePositions.home.y * h);
        ctx.lineTo(this.basePositions.first.x * w, this.basePositions.first.y * h);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(this.basePositions.home.x * w, this.basePositions.home.y * h);
        ctx.lineTo(this.basePositions.third.x * w, this.basePositions.third.y * h);
        ctx.stroke();

        // ピッチャーマウンド
        ctx.fillStyle = '#8b4513';
        ctx.beginPath();
        ctx.ellipse(w * this.basePositions.mound.x, h * this.basePositions.mound.y, 15, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // ホームプレート
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        const hx = w * this.basePositions.home.x;
        const hy = h * this.basePositions.home.y;
        ctx.moveTo(hx, hy - 5);
        ctx.lineTo(hx + 8, hy);
        ctx.lineTo(hx, hy + 5);
        ctx.lineTo(hx - 8, hy);
        ctx.closePath();
        ctx.fill();

        this.drawBases();
        this.drawPlayers();
        this.drawBall();
        ctx.restore();

        // 花火はグラウンドの上、画面全体に描く
        this.drawFireworks();
    },

    // グラウンドを描く範囲を決める（下の操作パネルに隠れないようにする）
    updateFieldArea() {
        const controls = document.getElementById('game-controls');
        const controlsH = controls ? controls.offsetHeight : 0;
        this.fieldTop = 60;
        this.fieldH = Math.max(200, this.height - controlsH - this.fieldTop);
    },

    drawBases() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.fieldH;

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;

        const baseSize = 12;

        ['first', 'second', 'third'].forEach(base => {
            const pos = this.basePositions[base];
            ctx.save();
            ctx.translate(pos.x * w, pos.y * h);
            ctx.rotate(Math.PI / 4);
            ctx.fillRect(-baseSize / 2, -baseSize / 2, baseSize, baseSize);
            ctx.strokeRect(-baseSize / 2, -baseSize / 2, baseSize, baseSize);
            ctx.restore();
        });
    },

    drawPlayers() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.fieldH;

        // 野手を描画
        for (const pos in this.players) {
            if (pos === 'BATTER') continue;

            const player = this.players[pos];
            this.drawFielder(player);
        }

        // 走者を描画
        for (const base in this.runners) {
            const runner = this.runners[base];
            if (!runner) continue;

            this.drawRunner(runner);
        }
        this.trotters.forEach(t => this.drawRunner(t));

        // 打者を描画（ダイヤモンドを回っている間は打席を空ける）
        if (!this.batterTrotting) this.drawBatter();
    },

    drawFielder(player) {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.fieldH;
        const x = player.x * w;
        const y = player.y * h;

        ctx.save();

        ctx.fillStyle = player.color;
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffdbac';
        ctx.beginPath();
        ctx.arc(x, y - 12, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    },

    drawRunner(runner) {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.fieldH;
        const x = runner.x * w;
        const y = runner.y * h;

        ctx.save();

        ctx.fillStyle = runner.color;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffdbac';
        ctx.beginPath();
        ctx.arc(x, y - 10, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    },

    drawBatter() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.fieldH;
        const player = this.players['BATTER'];

        if (!player) return;

        const x = player.x * w;
        const y = player.y * h;

        ctx.save();

        ctx.fillStyle = player.color;
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffdbac';
        ctx.beginPath();
        ctx.arc(x, y - 12, 6, 0, Math.PI * 2);
        ctx.fill();

        if (this.animations.batter.swinging) {
            const angle = (this.animations.batter.frame / 10) * Math.PI;
            ctx.strokeStyle = '#8b4513';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(x, y - 5);
            ctx.lineTo(x + Math.cos(angle) * 20, y - 5 + Math.sin(angle) * 20);
            ctx.stroke();
        } else {
            ctx.strokeStyle = '#8b4513';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(x + 5, y - 5);
            ctx.lineTo(x + 15, y - 15);
            ctx.stroke();
        }

        ctx.restore();
    },

    drawBall() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.fieldH;

        if (!this.ball.visible || this.ball.trail.length < 2) return;

        ctx.strokeStyle = this.ball.slow ? 'rgba(255, 230, 150, 0.75)' : 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = this.ball.slow ? 3 : 2;
        ctx.beginPath();

        for (let i = 0; i < this.ball.trail.length; i++) {
            const p = this.ball.trail[i];
            if (i === 0) {
                ctx.moveTo(p.x * w, p.y * h - p.z * 20);
            } else {
                ctx.lineTo(p.x * w, p.y * h - p.z * 20);
            }
        }

        ctx.stroke();

        const p = this.ball.trail[this.ball.trail.length - 1];
        const x = p.x * w;
        const y = p.y * h - p.z * 20;

        if (this.ball.slow) {
            // スローの打球は光の尾を引く
            const glow = ctx.createRadialGradient(x, y, 0, x, y, 18);
            glow.addColorStop(0, 'rgba(255, 240, 180, 0.9)');
            glow.addColorStop(1, 'rgba(255, 200, 80, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x, y, 18, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#c00';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI);
        ctx.stroke();
    },

    // 野手を目標位置に移動
    moveFielderTo(pos, x, y) {
        if (!this.players[pos]) return;

        this.players[pos].targetX = x;
        this.players[pos].targetY = y;
    },

    // 投球（from から to へ duration ミリ秒で届く。breakX は変化球の横の曲がり幅）
    throwPitch(from, to, duration, breakX = 0) {
        this.ball.visible = true;
        this.ball.trail = [];
        this.ball.vx = this.ball.vy = this.ball.vz = 0;
        this.ball.slow = 0;
        this.ball.pitch = { from, to, duration, breakX, start: performance.now() };
    },

    // 打球（direction: -45〜45度、type: 打球の種類）
    hitBall(direction, type) {
        const home = this.basePositions.home;
        this.ball.pitch = null;
        this.ball.slow = 0;
        this.ball.visible = true;
        this.ball.trail = [];
        this.ball.x = home.x;
        this.ball.y = home.y;
        this.ball.z = 0;

        const profile = {
            hr: { speed: 1.1, lift: 3.2 },
            triple: { speed: 0.9, lift: 2.0 },
            double: { speed: 0.8, lift: 1.6 },
            single: { speed: 0.6, lift: 0.6 },
            flyout: { speed: 0.6, lift: 2.4 },
            groundout: { speed: 0.5, lift: 0 },
            foul: { speed: 0.6, lift: 1.5 },
            bunt: { speed: 0.15, lift: 0 }
        }[type] || { speed: 0.6, lift: 1 };

        // ファウルはファウルゾーンへ
        let deg = direction;
        if (type === 'foul') deg = (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 30);
        const angle = deg * Math.PI / 180;

        this.ball.vx = Math.sin(angle) * profile.speed;
        this.ball.vy = -Math.cos(angle) * profile.speed;
        this.ball.vz = profile.lift;
    },

    // ホームランの打球をスローで見せる（hitBall の直後に呼ぶ）
    slowBall(factor = 0.45) {
        if (this.ball.visible) this.ball.slow = factor;
    },

    // ===== ホームランのダイヤモンド一周 =====
    trotters: [],

    // starts: 走り出す塁（'home' は打者）。前の走者から順に少しずつ遅れて走り出す
    startTrot(starts, color, delay = 600) {
        const order = ['home', 'first', 'second', 'third', 'home'];
        const now = performance.now();
        this.trotters = starts.map((base, i) => {
            const from = order.indexOf(base);
            const pos = this.basePositions[base];
            return {
                x: pos.x, y: pos.y, color,
                path: order.slice(from + 1).map(b => this.basePositions[b]),
                startAt: now + delay + i * 150,
                speed: 0.36,
                isBatter: base === 'home'
            };
        });
    },

    // 一周をすぐ終わらせる（余韻を飛ばしたとき）
    clearTrot() {
        this.trotters = [];
    },

    get batterTrotting() {
        return this.trotters.some(t => t.isBatter && t.path.length);
    },

    updateTrotters(deltaTime) {
        const now = performance.now();
        this.trotters.forEach(t => {
            if (now < t.startAt || !t.path.length) return;
            let move = t.speed * (deltaTime / 1000);
            while (move > 0 && t.path.length) {
                const target = t.path[0];
                const dx = target.x - t.x, dy = target.y - t.y;
                const dist = Math.hypot(dx, dy);
                if (dist <= move) {
                    t.x = target.x; t.y = target.y;
                    t.path.shift();
                    move -= dist;
                } else {
                    t.x += dx / dist * move; t.y += dy / dist * move;
                    move = 0;
                }
            }
        });
        // ホームに帰った走者は消す
        this.trotters = this.trotters.filter(t => t.path.length);
    }
};
