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
    },

    // ===== 歓声・応援（すべてその場で合成。音声ファイルは使わない） =====

    crowd: null,
    ouen: null,
    noiseBuf: null,

    // 2秒分のホワイトノイズ（使い回す）
    getNoise() {
        if (!this.noiseBuf) {
            const len = this.ctx.sampleRate * 2;
            this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
            const d = this.noiseBuf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        return this.noiseBuf;
    },

    noiseSource(loop = false) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.getNoise();
        src.loop = loop;
        // 毎回違う位置から鳴らして単調さを減らす
        return src;
    },

    // 観客のざわめき（試合中ずっと流れる）
    crowdStart() {
        if (!this.enabled || !this.ctx || this.crowd) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;

        const src = this.noiseSource(true);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 650;
        bp.Q.value = 0.5;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2200;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 1.5);

        // ゆっくり強弱をつけて、人の声の集まりらしくする
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.13;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.05;
        lfo.connect(lfoGain);
        lfoGain.connect(gain.gain);

        src.connect(bp);
        bp.connect(lp);
        lp.connect(gain);
        gain.connect(this.masterGain);
        src.start(t, Math.random() * 1.5);
        lfo.start(t);

        this.crowd = { src, lfo, gain };
    },

    crowdStop() {
        this.ouenStop();
        if (!this.crowd) return;
        const { src, lfo, gain } = this.crowd;
        const t = this.ctx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(gain.gain.value, t);
        gain.gain.linearRampToValueAtTime(0.0001, t + 0.8);
        src.stop(t + 1);
        lfo.stop(t + 1);
        this.crowd = null;
    },

    // 声の重なり（「ワー」「アー」）。pitchFrom → pitchTo へ音程が動く
    voices(count, pitchFrom, pitchTo, peak, duration, formant) {
        const ctx = this.ctx;
        const t = ctx.currentTime;
        for (let i = 0; i < count; i++) {
            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';
            const f0 = pitchFrom * (0.8 + Math.random() * 0.5);
            const f1 = pitchTo * (0.8 + Math.random() * 0.5);
            osc.frequency.setValueAtTime(f0, t);
            osc.frequency.linearRampToValueAtTime(f1, t + duration);
            // 揺らぎ
            const vib = ctx.createOscillator();
            vib.frequency.value = 4 + Math.random() * 3;
            const vibGain = ctx.createGain();
            vibGain.gain.value = f0 * 0.02;
            vib.connect(vibGain);
            vibGain.connect(osc.frequency);

            const filt = ctx.createBiquadFilter();
            filt.type = 'bandpass';
            filt.frequency.value = formant;
            filt.Q.value = 1.2;

            const g = ctx.createGain();
            const start = t + Math.random() * 0.25;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(peak / count, start + 0.25);
            g.gain.setValueAtTime(peak / count, start + duration * 0.45);
            g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

            osc.connect(filt);
            filt.connect(g);
            g.connect(this.masterGain);
            osc.start(t);
            vib.start(t);
            osc.stop(t + duration + 0.1);
            vib.stop(t + duration + 0.1);
        }
    },

    // ふくらむノイズ（大勢の声の土台）
    swell(peak, duration, freqFrom, freqTo) {
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const src = this.noiseSource(true);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 0.7;
        bp.frequency.setValueAtTime(freqFrom, t);
        bp.frequency.linearRampToValueAtTime(freqTo, t + duration);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.3);
        g.gain.setValueAtTime(peak, t + duration * 0.4);
        g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        src.start(t, Math.random() * 1.5);
        src.stop(t + duration + 0.1);
    },

    // 拍手（短いノイズを不規則に重ねる）
    applause(count, duration, peak) {
        const ctx = this.ctx;
        const t0 = ctx.currentTime;
        for (let i = 0; i < count; i++) {
            const t = t0 + 0.1 + Math.random() * duration;
            const src = this.noiseSource();
            const hp = ctx.createBiquadFilter();
            hp.type = 'bandpass';
            hp.frequency.value = 1500 + Math.random() * 1500;
            hp.Q.value = 1;
            const g = ctx.createGain();
            const v = peak * (0.4 + Math.random() * 0.6);
            g.gain.setValueAtTime(v, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
            src.connect(hp);
            hp.connect(g);
            g.connect(this.masterGain);
            src.start(t, Math.random() * 1.5);
            src.stop(t + 0.06);
        }
    },

    // 歓声。intensity は 0〜1（ホームランで1）
    cheer(intensity = 0.6) {
        if (!this.enabled || !this.ctx) return;
        const duration = 1.5 + intensity * 2.5;
        this.swell(0.12 + intensity * 0.25, duration, 900, 1300);
        this.voices(8, 380, 480, 0.12 + intensity * 0.2, duration, 900);
        this.applause(Math.round(20 + intensity * 80), duration * 0.9, 0.12);
    },

    // ため息（「あ〜あ」）
    groan(intensity = 0.5) {
        if (!this.enabled || !this.ctx) return;
        const duration = 1.2 + intensity * 1.0;
        this.swell(0.2 + intensity * 0.3, duration, 600, 300);
        this.voices(8, 300, 190, 0.25 + intensity * 0.3, duration, 600);
    },

    // 花火の音（「ドーン」＋「パチパチ」）
    fireworkBurst(big = false) {
        if (!this.enabled || !this.ctx) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;

        // 低い破裂音
        const boom = ctx.createOscillator();
        boom.type = 'sine';
        boom.frequency.setValueAtTime(big ? 90 : 120, t);
        boom.frequency.exponentialRampToValueAtTime(35, t + 0.5);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(big ? 0.6 : 0.4, t);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        boom.connect(bg);
        bg.connect(this.masterGain);
        boom.start(t);
        boom.stop(t + 0.8);

        // 空気が震える音
        const src = this.noiseSource();
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1800, t);
        lp.frequency.exponentialRampToValueAtTime(200, t + 0.8);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(big ? 0.35 : 0.25, t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        src.connect(lp);
        lp.connect(ng);
        ng.connect(this.masterGain);
        src.start(t, Math.random() * 1.5);
        src.stop(t + 1);

        // 火花のパチパチ
        for (let i = 0; i < (big ? 40 : 22); i++) {
            const tt = t + 0.25 + Math.random() * 1.1;
            const c = this.noiseSource();
            const hp = ctx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.value = 3000 + Math.random() * 3000;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.05 + Math.random() * 0.05, tt);
            g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.02);
            c.connect(hp);
            hp.connect(g);
            g.connect(this.masterGain);
            c.start(tt, Math.random() * 1.5);
            c.stop(tt + 0.03);
        }
    },

    // ===== 応援団（攻撃中に流れる太鼓・手拍子・トランペット） =====

    // オリジナルの短い旋律（4小節。null は休み）
    OUEN_MELODY: [
        'G4', null, 'G4', null, 'A4', null, 'G4', null,
        'E4', null, null, null, 'D4', null, 'E4', null,
        'G4', null, 'G4', null, 'A4', null, 'C5', null,
        'A4', null, 'G4', null, null, null, null, null
    ],
    OUEN_DRUM: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0],
    OUEN_CLAP: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1],

    noteFreq(name) {
        const semis = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
        const n = semis[name[0]] + (parseInt(name.slice(1), 10) - 4) * 12;
        return 440 * Math.pow(2, n / 12);
    },

    ouenStart() {
        if (!this.enabled || !this.ctx || this.ouen) return;
        const ctx = this.ctx;
        const bus = ctx.createGain();
        bus.gain.setValueAtTime(0.0001, ctx.currentTime);
        bus.gain.linearRampToValueAtTime(0.7, ctx.currentTime + 1);
        bus.connect(this.masterGain);

        const eighth = 60 / 132 / 2; // テンポ132
        const state = { bus, step: 0, next: ctx.currentTime + 0.3, timer: null };
        state.timer = setInterval(() => {
            // 0.15秒先までの音を予約する
            while (state.next < ctx.currentTime + 0.15) {
                this.ouenStep(state, state.next);
                state.next += eighth;
                state.step++;
            }
        }, 30);
        this.ouen = state;
    },

    ouenStep(state, t) {
        const i = state.step % 16;
        if (this.OUEN_DRUM[i]) this.drum(state.bus, t);
        if (this.OUEN_CLAP[i]) this.clap(state.bus, t);
        const note = this.OUEN_MELODY[state.step % this.OUEN_MELODY.length];
        if (note) this.trumpet(state.bus, t, this.noteFreq(note), 60 / 132 * 0.9);
    },

    drum(bus, t) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(110, t);
        osc.frequency.exponentialRampToValueAtTime(45, t + 0.15);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.35, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        osc.connect(g);
        g.connect(bus);
        osc.start(t);
        osc.stop(t + 0.3);
    },

    clap(bus, t) {
        // 大勢の手拍子：少しずつずらして重ねる
        for (let k = 0; k < 4; k++) {
            const tt = t + Math.random() * 0.02;
            const src = this.noiseSource();
            const bp = this.ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = 1200 + Math.random() * 800;
            bp.Q.value = 0.8;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.07, tt);
            g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08);
            src.connect(bp);
            bp.connect(g);
            g.connect(bus);
            src.start(tt, Math.random() * 1.5);
            src.stop(tt + 0.1);
        }
    },

    trumpet(bus, t, freq, length) {
        // 数本を少しずらして重ね、トランペット隊らしくする
        for (const detune of [-6, 0, 7]) {
            const osc = this.ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.value = freq;
            osc.detune.value = detune;
            const lp = this.ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(800, t);
            lp.frequency.linearRampToValueAtTime(2400, t + 0.05);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.03, t + 0.03);
            g.gain.setValueAtTime(0.03, t + length * 0.8);
            g.gain.exponentialRampToValueAtTime(0.0001, t + length);
            osc.connect(lp);
            lp.connect(g);
            g.connect(bus);
            osc.start(t);
            osc.stop(t + length + 0.05);
        }
    },

    ouenStop() {
        if (!this.ouen) return;
        const { bus, timer } = this.ouen;
        clearInterval(timer);
        const t = this.ctx.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(bus.gain.value, t);
        bus.gain.linearRampToValueAtTime(0.0001, t + 0.6);
        setTimeout(() => bus.disconnect(), 1000);
        this.ouen = null;
    }
};

// 初期化
function initAudio() {
    AudioSystem.init();
}