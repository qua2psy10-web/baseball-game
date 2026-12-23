// 実況ボイス（ブラウザの音声読み上げを使う。音声ファイルは不要）
const Commentary = {
    enabled: true,
    volume: 0.7,
    voice: null,
    unlocked: false,

    get supported() {
        return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    },

    init() {
        if (!this.supported) return;
        const pick = () => {
            const voices = speechSynthesis.getVoices().filter(v => /^ja/i.test(v.lang));
            // iPhone は Kyoko / Otoya、Mac は同名、Android・Chrome は Google 日本語 など
            this.voice = voices.find(v => /Otoya|Kyoko|Google/i.test(v.name)) || voices[0] || null;
        };
        pick();
        speechSynthesis.addEventListener?.('voiceschanged', pick);
    },

    // iPhone は最初の読み上げをタップの中で行わないと声が出ないので、空の発話で解禁する
    unlock() {
        if (!this.supported || this.unlocked) return;
        this.unlocked = true;
        try {
            const u = new SpeechSynthesisUtterance(' ');
            u.volume = 0;
            speechSynthesis.speak(u);
        } catch (e) { /* 読み上げできなくても続行 */ }
    },

    stop() {
        if (this.supported) speechSynthesis.cancel();
    },

    // lines を順番に読み上げる。excited は声の高さと速さ
    say(lines, { excited = true } = {}) {
        if (!this.enabled || !this.supported || !lines.length) return;
        speechSynthesis.cancel();
        lines.forEach(text => {
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'ja-JP';
            if (this.voice) u.voice = this.voice;
            u.rate = excited ? 1.15 : 1.0;
            u.pitch = excited ? 1.25 : 0.9;
            u.volume = Math.min(1, this.volume * 1.3);
            speechSynthesis.speak(u);
        });
    },

    pickOne(list) {
        return list[Math.floor(Math.random() * list.length)];
    },

    // ホームランの実況
    // opts: { cpu, runs, distance, count, walkOff, just }
    homeRun({ cpu = false, runs = 1, distance = 0, count = 0, walkOff = false, just = false } = {}) {
        if (cpu) {
            this.say([this.pickOne([
                'あーっと、打たれました。ホームランです。',
                '痛い一発を浴びました。',
                'これは入ってしまいました。'
            ])], { excited: false });
            return;
        }
        const opening = this.pickOne([
            ['打ったー！', '大きい！', '入ったー！ホームラン！'],
            ['打った！これは行ったか！', '行ったー！ホームラン！'],
            ['捉えた！', '高く上がって、伸びる伸びる！', 'スタンドイン！ホームラン！'],
            ['完璧な当たり！', '文句なし！ホームラン！']
        ]);
        const lines = just ? ['ジャストミート！', ...opening.slice(1)] : [...opening];
        if (walkOff) {
            lines.push('サヨナラホームラン！', '試合を決めました！');
        } else if (runs === 4) {
            lines.push('満塁ホームラン！');
        } else if (runs > 1) {
            lines.push(runs === 3 ? 'スリーランホームラン！' : 'ツーランホームラン！');
        }
        if (distance) lines.push(`飛距離、${distance}メートル！`);
        if (count) lines.push(`これで${count}本目！`);
        this.say(lines);
    }
};
