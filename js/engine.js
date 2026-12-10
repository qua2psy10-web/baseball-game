// ゲームエンジン - 選手が実際に動く本格的な野球ゲーム
const GameEngine = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    animationId: null,
    lastTime: 0,
    deltaTime: 0,

    // 野手の配置（正規化座標 0-1）
    fieldPositions: {
        'P': { x: 0.5, y: 0.42 },
        'C': { x: 0.5, y: 0.88 },
        '1B': { x: 0.72, y: 0.55 },
        '2B': { x: 0.62, y: 0.38 },
        '3B': { x: 0.28, y: 0.55 },
        'SS': { x: 0.38, y: 0.38 },
        'LF': { x: 0.12, y: 0.32 },
        'CF': { x: 0.5, y: 0.22 },
        'RF': { x: 0.88, y: 0.32 }
    },

    // 塁の位置
    basePositions: {
        first: { x: 0.75, y: 0.55 },
        second: { x: 0.5, y: 0.25 },
        third: { x: 0.25, y: 0.55 },
        home: { x: 0.5, y: 0.85 }
    },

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
        this.canvas = document.getElementById('game-canvas');
        if (!this.canvas) return;

        this.ctx = this.canvas.getContext('2d');
        this.resize();

        window.addEventListener('resize', () => this.resize());
    },

    // キャンバスリサイズ
    resize() {
        const container = document.getElementById('game-container');
        if (!container) return;

        const rect = container.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;

        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = rect.height + 'px';

        this.ctx.scale(dpr, dpr);

        this.width = rect.width;
        this.height = rect.height;
    },

    // 選手を初期化
    initPlayers(playerTeam, cpuTeam) {
        this.players = {};
        this.runners = {};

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
                speed: 0.15
            };
        });

        // 打者
        this.players['BATTER'] = {
            x: 0.25,
            y: 0.85,
            targetX: 0.25,
            targetY: 0.85,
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

    // ゲーム開始
    start() {
        this.lastTime = performance.now();
        this.gameLoop(this.lastTime);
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
        this.deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;

        this.update(this.deltaTime);
        this.render();

        this.animationId = requestAnimationFrame((t) => this.gameLoop(t));
    },

    // 更新
    update(deltaTime) {
        this.updatePlayers(deltaTime);
        this.updateBall(deltaTime);
        this.updateAnimations(deltaTime);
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

        this.ball.x += this.ball.vx * (deltaTime / 1000);
        this.ball.y += this.ball.vy * (deltaTime / 1000);
        this.ball.z += this.ball.vz * (deltaTime / 1000);

        // 重力
        this.ball.vz -= 9.8 * (deltaTime / 1000) * 0.1;

        // 地面に達したら
        if (this.ball.z < 0) {
            this.ball.z = 0;
            this.ball.vz = 0;
        }

        // 軌跡を記録
        this.ball.trail.push({ x: this.ball.x, y: this.ball.y, z: this.ball.z });
        if (this.ball.trail.length > 20) {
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
        const w = this.width;
        const h = this.height;

        // 背景（空）
        ctx.fillStyle = '#87CEEB';
        ctx.fillRect(0, 0, w, h * 0.3);

        // 芝生
        ctx.fillStyle = '#2d5a27';
        ctx.fillRect(0, h * 0.3, w, h * 0.7);

        // 芝生のストライプ
        ctx.fillStyle = '#264d22';
        for (let i = 0; i < 12; i++) {
            if (i % 2 === 0) {
                ctx.fillRect(0, h * 0.3 + i * (h * 0.7 / 12), w, h * 0.7 / 12);
            }
        }

        // 内野の土
        ctx.fillStyle = '#8b4513';
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.15);
        ctx.lineTo(w * 0.85, h * 0.5);
        ctx.lineTo(w * 0.5, h * 0.85);
        ctx.lineTo(w * 0.15, h * 0.5);
        ctx.closePath();
        ctx.fill();

        // 内野芝生
        ctx.fillStyle = '#2d5a27';
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.22);
        ctx.lineTo(w * 0.78, h * 0.5);
        ctx.lineTo(w * 0.5, h * 0.78);
        ctx.lineTo(w * 0.22, h * 0.5);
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
        ctx.ellipse(w * 0.5, h * 0.45, 15, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // ホームプレート
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.85 - 5);
        ctx.lineTo(w * 0.5 + 8, h * 0.85);
        ctx.lineTo(w * 0.5, h * 0.85 + 5);
        ctx.lineTo(w * 0.5 - 8, h * 0.85);
        ctx.closePath();
        ctx.fill();

        this.drawBases();
        this.drawPlayers();
        this.drawBall();
    },

    drawBases() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;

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
        const h = this.height;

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

        // 打者を描画
        this.drawBatter();
    },

    drawFielder(player) {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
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
        const h = this.height;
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
        const h = this.height;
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
        const h = this.height;

        if (!this.ball.visible || this.ball.trail.length < 2) return;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();

        for (let i = 0; i < this.ball.trail.length - 1; i++) {
            const p = this.ball.trail[i];
            if (i === 0) {
                ctx.moveTo(p.x * w, p.y * h);
            } else {
                ctx.lineTo(p.x * w, p.y * h);
            }
        }

        ctx.stroke();

        const p = this.ball.trail[this.ball.trail.length - 1];
        const x = p.x * w;
        const y = p.y * h - p.z * 20;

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

    // 球を打つ
    hitBall(direction, power) {
        this.ball.visible = true;
        this.ball.trail = [];

        const speed = power * 2;
        const angle = (direction / 90) * (Math.PI / 2);

        this.ball.vx = Math.sin(angle) * speed;
        this.ball.vy = -Math.cos(angle) * speed;
        this.ball.vz = power * 0.5;
    }
};
