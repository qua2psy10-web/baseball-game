// ゲームエンジン - キャンバス描画とゲームループ
const GameEngine = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    animationId: null,
    lastTime: 0,

    // 野手の位置（正規化座標 0-1）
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

    // 球の軌跡
    ballTrail: [],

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
        const deltaTime = currentTime - this.lastTime;
        this.lastTime = currentTime;

        this.update(deltaTime);
        this.render();

        this.animationId = requestAnimationFrame((t) => this.gameLoop(t));
    },

    // 更新
    update(deltaTime) {
        // 逻辑更新
    },

    // 描画
    render() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;

        // 背景（空）
        ctx.fillStyle = '#87CEEB';
        ctx.fillRect(0, 0, w, h);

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

        // 一塁側
        ctx.beginPath();
        ctx.moveTo(this.basePositions.home.x * w, this.basePositions.home.y * h);
        ctx.lineTo(this.basePositions.first.x * w, this.basePositions.first.y * h);
        ctx.stroke();

        // 三塁側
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

        // 塁
        this.drawBases();

        // 選手
        this.drawPlayers();
    },

    // 塁描画
    drawBases() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;

        const baseSize = 12;

        // 一塁
        ctx.save();
        ctx.translate(this.basePositions.first.x * w, this.basePositions.first.y * h);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-baseSize / 2, -baseSize / 2, baseSize, baseSize);
        ctx.strokeRect(-baseSize / 2, -baseSize / 2, baseSize, baseSize);
        ctx.restore();

        // 二塁
        ctx.save();
        ctx.translate(this.basePositions.second.x * w, this.basePositions.second.y * h);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-baseSize / 2, -baseSize / 2, baseSize, baseSize);
        ctx.strokeRect(-baseSize / 2, -baseSize / 2, baseSize, baseSize);
        ctx.restore();

        // 三塁
        ctx.save();
        ctx.translate(this.basePositions.third.x * w, this.basePositions.third.y * h);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-baseSize / 2, -baseSize / 2, baseSize, baseSize);
        ctx.strokeRect(-baseSize / 2, -baseSize / 2, baseSize, baseSize);
        ctx.restore();
    },

    // 選手描画
    drawPlayers() {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;

        // 投手
        this.drawPlayer(w * 0.5, h * 0.42, '#003087', 'P');

        // 捕手
        this.drawPlayer(w * 0.5, h * 0.88, '#fd5a1d', 'C');

        // 野手
        const fielders = ['1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
        fielders.forEach(pos => {
            const p = this.fieldPositions[pos];
            this.drawPlayer(p.x * w, p.y * h, '#fd5a1d', pos);
        });

        // 打者
        this.drawBatter();
    },

    // 選手描画
    drawPlayer(x, y, color, label) {
        const ctx = this.ctx;

        ctx.save();

        // 体
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fill();

        // ヘッド
        ctx.fillStyle = '#ffdbac';
        ctx.beginPath();
        ctx.arc(x, y - 12, 6, 0, Math.PI * 2);
        ctx.fill();

        // ラベル
        if (label) {
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 8px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(label, x, y + 4);
        }

        ctx.restore();
    },

    // 打者描画
    drawBatter() {
        const ctx = this.ctx;
        const x = this.width * 0.25;
        const y = this.height * 0.85;

        ctx.save();

        // 体
        ctx.fillStyle = '#fd5a1d';
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.fill();

        // ヘッド
        ctx.fillStyle = '#ffdbac';
        ctx.beginPath();
        ctx.arc(x, y - 12, 6, 0, Math.PI * 2);
        ctx.fill();

        // バット
        ctx.strokeStyle = '#8b4513';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + 5, y - 5);
        ctx.lineTo(x + 15, y - 15);
        ctx.stroke();

        ctx.restore();
    },

    // 球の軌跡描画
    drawBall(trail) {
        const ctx = this.ctx;

        if (!trail || trail.length < 2) return;

        // 軌跡
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();

        for (let i = 0; i < trail.length - 2; i++) {
            const p = trail[i];
            if (i === 0) {
                ctx.moveTo(p.x, p.y);
            } else {
                ctx.lineTo(p.x, p.y);
            }
        }

        ctx.stroke();

        // 球
        if (trail.length > 0) {
            const p = trail[trail.length - 1];
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
            ctx.fill();

            // 縫い目
            ctx.strokeStyle = '#c00';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3, 0, Math.PI);
            ctx.stroke();
        }
    }
};