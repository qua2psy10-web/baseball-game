// サウンドシステム（Web Audio API）
const AudioSystem = {
    ctx: null,
    masterGain: null,
    enabled: true,
    volume: 0.7,

    init() {
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.volume;
            this.masterGain.connect(this.ctx.destination);
        } catch (e) {
            console.warn('Web Audio API not supported');
            this.enabled = false;
        }
    },

    // ブラウザは操作前の音声再生を止めているので、タップ時に再開する
    unlock() {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    },

    setVolume(v) {
        this.volume = v;
        if (this.masterGain) {
            this.masterGain.gain.value = v;
        }
    },

    // 基本的な音生成
    playTone(frequency, duration, type = 'sine', volume = 0.3) {
        if (!this.enabled || !this.ctx) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.value = frequency;

        gain.gain.setValueAtTime(volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this.masterGain);

        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    },

    // ノイズ生成
    playNoise(duration, volume = 0.3) {
        if (!this.enabled || !this.ctx) return;

        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const source = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();

        source.buffer = buffer;

        gain.gain.setValueAtTime(volume, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

        source.connect(gain);
        gain.connect(this.masterGain);

        source.start();
    },

    // バットで打った音
    batHit() {
        this.playNoise(0.1, 0.5);
        this.playTone(800, 0.15, 'square', 0.4);
    },

    // キャッチ音
    catchBall() {
        this.playNoise(0.08, 0.3);
        this.playTone(400, 0.1, 'sine', 0.2);
    },

    // ストライク
    strike() {
        this.playTone(200, 0.2, 'sawtooth', 0.3);
    },

    // ボール
    ball() {
        this.playTone(300, 0.15, 'sine', 0.2);
    },

    // ホームラン
    homeRun() {
        // 歓声
        this.playNoise(0.8, 0.4);
        // ホーン
        setTimeout(() => this.playTone(523, 0.3, 'sine', 0.3), 0);
        setTimeout(() => this.playTone(659, 0.3, 'sine', 0.3), 100);
        setTimeout(() => this.playTone(784, 0.5, 'sine', 0.4), 200);
    },

    // 得点
    score() {
        this.playTone(523, 0.2, 'sine', 0.3);
        setTimeout(() => this.playTone(659, 0.2, 'sine', 0.3), 100);
        setTimeout(() => this.playTone(784, 0.3, 'sine', 0.4), 200);
    },

    // 三振
    strikeout() {
        this.playTone(150, 0.3, 'sawtooth', 0.3);
        setTimeout(() => this.playTone(120, 0.4, 'sawtooth', 0.3), 150);
    },

    // アウト
    out() {
        this.playTone(200, 0.2, 'square', 0.25);
    },

    // 審判の音声風
    umpire() {
        this.playTone(350, 0.15, 'sine', 0.2);
    }
};

// 初期化
function initAudio() {
    AudioSystem.init();
}