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
    // queue: true なら読み上げ中の実況を止めずに後ろへつなげる
    say(lines, { excited = true, queue = false } = {}) {
        if (!this.enabled || !this.supported || !lines.length) return;
        if (!queue) speechSynthesis.cancel();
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

    // 打球方向（度。マイナスがレフト側）から守備位置の名前
    fieldSide(direction) {
        if (direction === null || direction === undefined) return this.pickOne(['レフト', 'センター', 'ライト']);
        return direction < -15 ? 'レフト' : direction > 15 ? 'ライト' : 'センター';
    },

    // ヒットの実況
    // opts: { type: single/double/triple, runs, direction, cpu, walkOff }
    // batter: { name, slot, pinch, h, hr, ab（この打席の前までの成績） }。試合のときだけ
    hit({ type = 'single', runs = 0, direction = null, cpu = false, walkOff = false, batter = null } = {}) {
        const name = batter ? batter.name : '';
        const hToday = batter ? batter.h + 1 : 0; // このヒットで今日何本目か
        if (cpu) {
            const lines = [(name ? `${name}に、` : '') + {
                single: 'ヒットを許しました。',
                double: 'ツーベースを打たれました。',
                triple: 'スリーベースを打たれました。'
            }[type]];
            if (runs > 0) lines.push(`${runs}点を失いました。`);
            if (name && hToday >= 3) lines.push(`${name}には猛打賞を許しました。`);
            else if (name && hToday === 2) lines.push(`${name}は今日2本目のヒットです。`);
            this.say(lines, { excited: false });
            return;
        }
        const side = this.fieldSide(direction);
        const lines = {
            single: this.pickOne([
                ['打った！', `${side}前に落ちた！ヒット！`],
                ['うまく合わせた！', `${side}前ヒット！`],
                [`鋭い当たり！${side}前へ抜けていく！`, 'ヒット！']
            ]),
            double: this.pickOne([
                ['打った！', `${side}へ大きな当たり！`, 'ツーベースヒット！'],
                [`${side}の頭上を越えた！`, '長打コース！ツーベース！']
            ]),
            triple: this.pickOne([
                [`${side}を破った！`, 'ランナーは三塁へ！スリーベース！'],
                ['大きい当たり！', `${side}の奥まで転がる！`, 'スリーベースヒット！']
            ])
        }[type] || ['ヒット！'];
        if (name) lines[0] = `${name}、${lines[0]}`; // 「田中、打った！」
        if (walkOff) {
            lines.push('サヨナラタイムリー！', name ? `${name}が試合を決めました！` : '試合を決めました！');
        } else if (runs > 0) {
            lines.push(runs === 1 ? 'タイムリー！1点が入ります！' : `タイムリー！${runs}点が入ります！`);
        }
        if (name && !walkOff) {
            if (hToday >= 3) lines.push(hToday === 3 ? `今日3本目のヒット！猛打賞です！` : `今日${hToday}本目のヒット！大当たりです！`);
            else if (hToday === 2) lines.push('今日2本目のヒットです！');
            else if (batter.pinch) lines.push('代打で結果を出しました！');
            else if (batter.ab >= 2) lines.push('これが今日初ヒット！');
        }
        this.say(lines);
    },

    // 三振の実況
    // opts: { kind: swing/look/bunt/auto, ours（あなたの投手が奪った三振）, kmh, pitchName, threeOuts }
    // batter: { name, slot, pinch, h, hr, ab（この打席の前までの成績） }。試合のときだけ
    strikeout({ kind = 'swing', ours = false, kmh = 0, pitchName = '', threeOuts = false, batter = null } = {}) {
        const name = batter ? batter.name : '';
        if (ours) {
            const lines = [...{
                swing: this.pickOne([['空振り三振！'], ['バットが空を切った！', '空振り三振！'], ['振らせた！', '空振り三振！']]),
                look: this.pickOne([['見逃し三振！'], ['手が出ない！', '見逃し三振！'], ['ズバッと決まった！', '見逃し三振！']]),
                auto: this.pickOne([['三振！'], ['三振に打ち取りました！']])
            }[kind] || ['三振！']];
            // 「加藤を空振り三振！」
            if (name) {
                const k = lines.findIndex(l => l.includes('三振'));
                lines[k] = `${name}を${lines[k]}`;
                if (!batter.pinch && batter.slot === 4) lines.push('4番を封じました！');
                else if (!batter.pinch && batter.h >= 2) lines.push('当たっているバッターを抑えました！');
            }
            if (kmh && Math.random() < 0.6) {
                lines.push(pitchName ? `最後は${kmh}キロの${pitchName}！` : `最後は${kmh}キロ！`);
            }
            if (threeOuts) lines.push('スリーアウト、チェンジ！');
            this.say(lines);
            return;
        }
        const lines = [{
            swing: this.pickOne(['空振り三振。', '空振り三振に倒れました。']),
            look: this.pickOne(['見逃し三振。', 'バットが出ず、見逃し三振です。']),
            bunt: 'スリーバント失敗、三振です。',
            auto: '三振です。'
        }[kind] || '三振です。'];
        if (name) {
            lines[0] = `${name}、${lines[0]}`; // 「田中、空振り三振。」
            if (!batter.pinch && batter.ab >= 2 && batter.h === 0) lines.push(`今日は${batter.ab + 1}打数ノーヒットです。`);
        }
        if (threeOuts) lines.push('スリーアウト、チェンジです。');
        this.say(lines, { excited: false });
    },

    // フォアボールの実況
    // opts: { ours（あなたのチームが選んだ）, runs（押し出し）, walkOff, fullCount, loaded（満塁になった） }
    // 死球（デッドボール）の実況
    // opts: { ours（あなたのチームの打者に当たった）, runs（押し出しの点）, walkOff, swing, kmh, inning, extra, loaded }
    hitByPitch({ ours = true, runs = 0, walkOff = false, swing = null, kmh = 140, inning = 9, extra = false, loaded = false } = {}) {
        const fast = kmh >= 145;
        if (ours) {
            const lines = [
                this.pickOne(['あっと、当たりました！デッドボール！', '危ない！体に当たりました！デッドボールです！']),
                fast ? `${kmh}キロの速球、これは痛い！` : this.pickOne(['打者、顔をしかめています。', '痛そうです。'])
            ];
            if (walkOff) {
                lines.push('押し出しデッドボールでサヨナラ！', `${extra ? `延長${inning}回、` : ''}まさかの幕切れです！`);
            } else if (runs > 0) {
                lines.push('押し出しで1点が入ります！');
                if (swing === 'tie') lines.push('デッドボールで同点です！');
                else if (swing === 'ahead') lines.push('デッドボールで勝ち越し！');
                else if (swing === 'flip') lines.push('デッドボールで逆転です！');
            } else {
                lines.push(this.pickOne(['それでも打者は一塁へ歩きます。', '打者は大丈夫そうです、一塁へ。']));
                if (loaded) lines.push('これで満塁です！');
            }
            this.say(lines);
            return;
        }
        const lines = [
            this.pickOne(['あっと、すっぽ抜けた！デッドボールです。', '内角を攻めた球が当たってしまいました。デッドボール。']),
            'ピッチャー、帽子を取って謝っています。'
        ];
        if (runs > 0) {
            lines.push('押し出しで1点を失いました。');
            if (swing === 'tie') lines.push('同点にされてしまいました。');
            else if (swing === 'ahead') lines.push('勝ち越しを許しました。');
            else if (swing === 'flip') lines.push('逆転を許してしまいました。');
        } else if (loaded) lines.push('満塁のピンチです。');
        this.say(lines, { excited: false });
    },

    // 押し出しのとき：swing（'tie' 同点 / 'ahead' 勝ち越し / 'flip' 逆転）、pushCount（この回の押し出しの数）
    walk({ ours = true, runs = 0, walkOff = false, fullCount = false, loaded = false, swing = null, pushCount = 0, inning = 9, extra = false } = {}) {
        const repeat = pushCount >= 2 ? `この回${pushCount}つ目の押し出しです！` : null;
        if (ours) {
            if (runs > 0) {
                // 押し出し：満塁でフォアボールを選び、労せずに1点
                const lines = [fullCount ? 'フルカウントから、ボール！フォアボール！' : 'ボール、フォア！'];
                if (walkOff) {
                    lines.push('押し出しサヨナラ！', `${extra ? `延長${inning}回、` : ''}バットを振らずに試合を決めました！`, '三塁ランナーがゆっくりとホームイン、試合終了です！');
                } else {
                    lines.push('押し出し！三塁ランナーがホームに歩いて帰ってきます！');
                    if (swing === 'tie') lines.push('押し出しで同点に追いつきました！');
                    else if (swing === 'ahead') lines.push('押し出しで勝ち越し！');
                    else if (swing === 'flip') lines.push('押し出しで逆転です！');
                    else lines.push(this.pickOne(['よく見ました、1点追加！', '相手投手、ストライクが入りません！']));
                    if (repeat) lines.push(repeat, '相手投手は完全に崩れています！');
                    else if (!swing) lines.push('満塁のまま、チャンスが続きます！');
                }
                this.say(lines);
                return;
            }
            const lines = fullCount
                ? ['フルカウントから粘りました！', 'フォアボール！']
                : [...this.pickOne([['フォアボール！', 'よく見ました！'], ['選びました！フォアボール！'], ['ボール、フォア！', '一塁へ歩きます！']])];
            if (loaded) lines.push('これで満塁です！');
            this.say(lines);
            return;
        }
        if (runs > 0) {
            const lines = [fullCount ? 'フルカウントから、外れてしまいました。' : 'ストライクが入りません。', '押し出しのフォアボール、1点を失いました。'];
            if (swing === 'tie') lines.push('押し出しで同点にされてしまいました。');
            else if (swing === 'ahead') lines.push('押し出しで勝ち越しを許しました。');
            else if (swing === 'flip') lines.push('押し出しで逆転を許してしまいました。');
            if (repeat) lines.push(repeat, '立て直したいところです。');
            else lines.push('満塁のピンチは続きます。');
            this.say(lines, { excited: false });
            return;
        }
        const lines = [this.pickOne(['フォアボールを与えました。', 'ストライクが入りません。フォアボールです。'])];
        if (loaded) lines.push('満塁のピンチです。');
        this.say(lines, { excited: false });
    },

    // 盗塁の実況（盗塁はあなたのチームだけ）
    // opts: { success, to: second/third/home, walkOff, threeOuts }
    // name: 走ったランナーの名前、fast: 俊足か
    steal({ success = true, to = 'second', walkOff = false, threeOuts = false, gameOver = false, scoring = false, name = '', fast = false } = {}) {
        // 「一塁ランナー佐藤、走った！」
        const who = name ? `${{ second: '一塁', third: '二塁', home: '三塁' }[to] || ''}ランナー${name}、` : '';
        if (success) {
            const lines = {
                second: this.pickOne([['走った！', 'セーフ！盗塁成功！'], ['いいスタート！', '二塁へ滑り込んで、セーフ！']]),
                third: [this.pickOne(['三塁へ走った！', '思い切って三塁へ！']), 'セーフ！三盗成功！'],
                home: ['ホームへ突っ込んだ！', 'セーフ！ホームスチール成功！']
            }[to] || ['セーフ！盗塁成功！'];
            lines[0] = who + lines[0];
            if (fast && !walkOff) lines.push(this.pickOne(['自慢の俊足を生かしました！', 'さすがの俊足です！']));
            if (walkOff) lines.push('サヨナラのホームスチール！', '試合が決まりました！');
            else if (to === 'home') lines.push('1点が入りました！');
            this.say(lines);
            return;
        }
        // 盗塁死：どの塁で刺されたか、得点圏の走者を失ったか、試合が終わるかで言い方を変える
        const lines = {
            second: [this.pickOne(['走った！しかしキャッチャーから矢のような送球！', '走った！キャッチャー、二塁へ送球！']), 'タッチアウト！盗塁失敗です。'],
            third: ['三塁を狙った！', 'しかし送球が早い！タッチアウト！三盗失敗です。'],
            home: ['ホームへ突っ込んだ！', 'しかしボールが先に返ってきた！本塁タッチアウト！']
        }[to] || ['走りましたが、タッチアウト。', '盗塁失敗です。'];
        lines[0] = who + lines[0];
        if (fast) lines.push(`俊足の${name || 'ランナー'}でも刺されました。`);
        if (gameOver) lines.push('これでスリーアウト、試合終了です。', 'まさか盗塁死で試合が終わってしまいました。');
        else if (threeOuts) lines.push(scoring ? '得点圏のランナーを失って、スリーアウト、チェンジです。' : 'スリーアウト、チェンジです。');
        else if (scoring) lines.push('得点圏のランナーがいなくなりました。');
        else lines.push(this.pickOne(['チャンスがしぼんでしまいました。', '思い切ったスタートでしたが、惜しくもアウト。']));
        this.say(lines, { excited: false });
    },

    // 相手チームの盗塁（あなたのチームの守り）
    // opts: { success（盗塁された）, to（'second' / 'third'）, threeOuts }
    // opts: { success, to, threeOuts, gameOver（このアウトで試合終了）, outs（アウト後）, close（最終回以降で2点差以内）, strongArm, pitcher, quick }
    cpuSteal({ success = false, to = 'second', threeOuts = false, gameOver = false, outs = 1, close = false, strongArm = false, pitcher = '', quick = false, name = '', fast = false } = {}) {
        const start = to === 'third' ? `二塁ランナー${name}、三塁へ走った！` : `一塁ランナー${name}、走った！`;
        if (success) {
            this.say([start,
                to === 'third' ? 'セーフ。三盗を許しました。' : 'セーフ。盗塁を許しました。',
                ...(fast ? ['俊足を生かされました。'] : []),
                'ピンチが広がります。'], { excited: false });
            return;
        }
        // 盗塁阻止：三盗か二盗か、強肩か、投手のクイック、アウトカウント、終盤の接戦、試合終了で言い方を変える
        const lines = [start];
        lines.push(to === 'third' ? 'キャッチャー、三塁へ矢のような送球！' : 'キャッチャー、素早く二塁へ送球！');
        lines.push(fast ? 'タッチアウト！俊足のランナーを刺しました！' : 'タッチアウト！盗塁阻止！');
        if (strongArm) lines.push(this.pickOne(['チーム自慢の強肩です！', '見事な強肩です！']));
        else if (quick && pitcher) lines.push(`ピッチャー${pitcher}の素早いクイックも光りました！`);
        else lines.push(this.pickOne(['ドンピシャの送球です！', '完璧なタイミングでした！']));
        if (to === 'third') lines.push('得点圏のランナーを刺しました！');
        if (gameOver) lines.push('これでスリーアウト、試合終了！', '最後は盗塁阻止で、ゲームセットです！');
        else if (threeOuts) lines.push(close ? '終盤のピンチの芽を摘んで、スリーアウト、チェンジ！' : 'スリーアウト、チェンジ！');
        else if (outs === 2) lines.push('これでツーアウト。ランナーがいなくなりました。');
        else lines.push(this.pickOne(['ピンチの芽を摘みました！', 'ランナーを消して、ワンアウトです。']));
        this.say(lines);
    },

    // バントの実況（バントはあなたのチームだけ）
    // opts: { kind: foul/safety/sacrifice/out, runs（スクイズの点）, walkOff, threeOuts }
    // 投手交代の実況
    // opts: { from, to, type（エース/速球派/技巧派/変化球派/守護神）, role, count（前の投手の球数）, tired, maxKmh, best, last（最後の投手） }
    pitcherChange({ from = '', to = '', type = '', role = '', count = 0, tired = false, maxKmh = 145, best = '', last = false, reason = '', runs = 0 } = {}) {
        const lines = ['ここで、ピッチャーの交代です。'];
        // reason はおまかせの守りで自動交代したときの理由（'save' / 'battered' / 'tired'）
        if (reason === 'save') lines.push('リードを守りきるため、ベンチが動きました。', `${from}は${count}球でマウンドを降ります。`);
        else if (reason === 'battered') lines.push(`${runs}点を失った${from}、ここで交代です。`, '流れを断ち切れるか。');
        else if (count > 0) lines.push(tired ? `${count}球を投げた${from}、ここでお役御免です。` : `${from}は${count}球でマウンドを降ります。`);
        else lines.push(`${from}は、1球も投げずに交代です。`);
        lines.push(`${from}に代わりまして、${to}がマウンドへ。`);
        const typeLine = {
            'エース': 'チームのエースが、ここで登場です。',
            '速球派': maxKmh >= 150 ? `最速${maxKmh}キロ、速球派の${to}です。力でねじ伏せられるか。` : `速球派の${to}です。力で押していきます。`,
            '技巧派': `コントロールが持ち味の技巧派、${to}。得意の${best}で打たせて取ります。`,
            '変化球派': `よく曲がる${best}が武器の${to}です。`,
            '守護神': '満を持して、守護神の登場です！'
        }[type];
        if (typeLine) lines.push(typeLine);
        if (last) lines.push('これでブルペンの投手は使い切りました。');
        this.say(lines, { excited: type === '守護神' });
    },

    // 相手チームの投手交代（あなたのチームの攻撃中）
    // opts: { team, from, to, type, reason（'save' 守護神投入 / 'tired' 疲れ / 'battered' 打ち込まれた）, count, runs, maxKmh, best }
    cpuPitcherChange({ team = '', from = '', to = '', type = '', reason = 'tired', count = 0, runs = 0, maxKmh = 145, best = '' } = {}) {
        const lines = [`${team}、ここでピッチャーの交代です。`];
        if (reason === 'save') lines.push('リードを守りに、抑えを送り込んできました。');
        else if (reason === 'battered') lines.push(`${runs}点を失った${from}、たまらずマウンドを降ります。`, '打線がピッチャーを引きずり降ろしました！');
        else lines.push(`${from}は${count}球、球威が落ちたところで降板です。`);
        lines.push(`${from}に代わりまして、${to}。`);
        const typeLine = {
            '速球派': `最速${maxKmh}キロの速球派です。振り遅れないようにしたい。`,
            '技巧派': `コントロールのいい技巧派。${best}に気をつけたいところです。`,
            '変化球派': `${best}がよく曲がるピッチャーです。`,
            '守護神': `相手の守護神、${to}。得意の${best}をどう打つか、ここが正念場です。`
        }[type];
        if (typeLine) lines.push(typeLine);
        this.say(lines, { excited: reason === 'battered', queue: true });
    },

    // 打席に入る打者の紹介（落ち着いた声。前の実況のあとに続ける）
    // opts: { ours, slot（打順）, name, posName（守備位置）, type（打者の特徴）, pa（この試合の打席数）, ab, h, hr, rbi,
    //         scoring（得点圏に走者）, team（相手チームの名前） }
    batterIntro({ ours = true, slot = 1, name = '', posName = '', type = '', pa = 0, ab = 0, h = 0, hr = 0, rbi = 0, scoring = false, team = '', season = null } = {}) {
        const lines = [];
        if (pa === 0) {
            // 第1打席は、打順・守備位置・名前をきちんと紹介する
            lines.push(`${slot}番、${posName}、${name}。`);
            const tag = {
                1: ours ? (type === '俊足' || type === '守備の要' ? '俊足のリードオフマンです。' : '今日はこの選手が切り込み隊長です。') : `${team}のリードオフマン、塁に出すと厄介です。`,
                4: ours ? (type === '主砲' ? 'チームの主砲です。' : '今日は4番に座ります。') : `${team}の4番、一発に気をつけたいバッターです。`
            }[slot];
            if (tag) lines.push(tag);
            const sl = this.seasonBatterLine(ours, season);
            if (sl) lines.push(sl);
        } else {
            lines.push(`${slot}番、${name}。`);
            if (hr > 0) lines.push(hr === 1 ? '今日はすでにホームランを打っています。' : `今日はホームランを${hr}本打っています。`);
            else if (h >= 2) lines.push(ours ? `今日は${ab}打数${h}安打、当たっています！` : `今日は${ab}打数${h}安打、当たっているバッターです。`);
            else if (h === 1) lines.push(`今日は${ab}打数1安打。`);
            else if (ab >= 2) lines.push(ours ? `今日は${ab}打数ノーヒット。そろそろ一本ほしいところです。` : `今日は${ab}打数ノーヒットに抑えています。`);
            else if (ab === 1) lines.push('前の打席は凡退でした。');
            if (rbi >= 2 && hr === 0) lines.push(`ここまで${rbi}打点です。`);
        }
        if (scoring && (type === '勝負強い' || slot === 4)) lines.push(ours ? 'チャンスに強いバッターです！' : 'チャンスに強いバッター、ここは要注意です。');
        this.say(lines, { excited: false, queue: true });
    },

    // シーズン戦の第1打席で、シーズン成績やタイトル争いを伝える
    // season: League.playerSeason の結果（相手チームの選手は、あなたのチームとの試合の成績）
    seasonBatterLine(ours, season) {
        if (!season) return '';
        const avg = season.avg.toFixed(3).replace(/^0/, '');
        const tops = [season.hrTop ? '本塁打' : '', season.rbiTop ? '打点' : '', season.avgTop ? '打率' : ''].filter(Boolean);
        if (ours) {
            if (tops.length >= 2) return `${tops.join('・')}の${tops.length === 3 ? '三' : '二'}部門でリーグトップ。タイトル争いの中心です！`;
            if (season.hrTop) return `本塁打王争いトップ、今シーズン${season.hr}本です。`;
            if (season.avgTop) return `首位打者争いトップ、打率${avg}です。`;
            if (season.rbiTop) return `打点王争いトップ、今シーズン${season.rbi}打点です。`;
            if (season.ab >= 8 && season.avg >= 0.35) return `今シーズン打率${avg}、好調です。`;
            if (season.ab >= 8 && season.avg < 0.2) return `今シーズンは打率${avg}と苦しんでいます。`;
            if (season.hr >= 3) return `今シーズン${season.hr}本のホームランを打っています。`;
            return '';
        }
        if (season.hrTop) return `本塁打王争いトップの${season.hr}本。一発に注意です。`;
        if (season.ab >= 4 && season.avg >= 0.4) return `今シーズン、こちらとの対戦で打率${avg}。よく打たれている相手です。`;
        if (season.ab >= 4 && season.h === 0) return 'ここまでこちらの投手陣がノーヒットに抑えています。';
        return '';
    },

    // シーズン戦の試合前。sit: League.situation() の結果と team（あなたのチーム名）
    seasonGameStart(sit) {
        const lines = [];
        if (sit.first) {
            lines.push('いよいよシーズン開幕です！', `全${sit.total}試合の戦い、${sit.team}の開幕戦の相手は${sit.oppName}です。`);
        } else {
            lines.push(sit.last ? `いよいよ今シーズン最終戦、相手は${sit.oppName}です。` : `シーズン第${sit.gameNo}戦、相手は${sit.oppName}です。`);
            const rec = `${sit.w}勝${sit.l}敗${sit.d ? sit.d + '分' : ''}`;
            const gb = (g) => (g % 1 ? g.toFixed(1) : String(g)) + 'ゲーム差';
            if (sit.rank === 1) lines.push(sit.lead > 0 ? `${sit.team}は${rec}で首位、2位とは${gb(sit.lead)}です。` : `${sit.team}は${rec}で、首位に並んでいます。`);
            else lines.push(`${sit.team}は${rec}で${sit.rank}位、首位とは${gb(sit.gb)}です。`);
            if (sit.topBattle) lines.push(this.pickOne(['首位攻防戦です！', '1位と2位の直接対決、首位攻防戦です！']));
            else if (sit.oppRank === 1) lines.push('首位のチームを相手に、どこまで戦えるか。');
        }
        if (sit.magic === 1) lines.push('この試合に勝てば、優勝が決まります！');
        else if (sit.magic) lines.push(`優勝へのマジックは${sit.magic}です。`);
        else if (sit.lastChance) lines.push(sit.last ? '優勝の望みをつなぐには、勝つしかありません！' : '負ければ優勝の可能性がなくなる、大事な一戦です！');
        else if (sit.eliminated && !sit.first) lines.push('優勝はなくなりましたが、一つでも上の順位を目指します。');
        this.say(lines, { excited: sit.first || sit.magic === 1 || sit.topBattle || sit.lastChance });
    },

    // 俊足の打者の内野安打
    // opts: { ours, name, runs（押し出しの点）, h（今日何本目のヒットか）, bases（内野安打のあとの塁） }
    infieldHit({ ours = true, name = '', runs = 0, h = 1, bases = [] } = {}) {
        if (ours) {
            const lines = [this.pickOne(['ボテボテのゴロ！', '三遊間へのゴロ！', '高く弾んだ！']),
                this.pickOne([`${name}、一塁へ全力疾走！`, `${name}、速い速い！`]),
                'セーフ！内野安打！'];
            lines.push(this.pickOne(['俊足を生かしました！', '足で稼いだヒットです！']));
            if (runs > 0) lines.push('押し出しで1点が入ります！');
            else if (bases.length === 3) lines.push('これで満塁です！');
            if (h >= 2) lines.push(`今日${h}本目のヒットです！`);
            this.say(lines);
            return;
        }
        const lines = [this.pickOne(['ボテボテのゴロ。', '内野へのゴロ。']), `${name}の足が速い。`, '一塁セーフ、内野安打です。'];
        if (runs > 0) lines.push('押し出しで1点を失いました。');
        else lines.push('俊足のランナーを出してしまいました。盗塁にも気をつけたいところです。');
        this.say(lines, { excited: false });
    },

    // 代打の実況（あなたのチームの攻撃）
    // opts: { name, type（長距離砲/巧打者/勝負強い/代打の切り札）, scoring（得点圏に走者）, late（終盤）, close（2点差以内）, behind, last（控えを使い切った） }
    // replaced: 代わる打順の選手（例「3番、佐藤」）
    pinchHitter({ name = '', type = '', scoring = false, late = false, close = false, behind = false, last = false, replaced = '' } = {}) {
        const lines = ['ここで代打です。', replaced ? `${replaced}に代わりまして、バッター、${name}。` : `バッター、${name}。`];
        const typeLine = {
            '長距離砲': '当たれば一発のある長距離砲。思い切りのいいスイングに期待です。',
            '巧打者': 'ミートのうまい巧打者。しぶとくつないでいけるか。',
            '勝負強い': scoring ? 'チャンスに強いバッターです。ここで一本出るか！' : 'チャンスに強いことで知られるバッターです。',
            '代打の切り札': '代打の切り札が、満を持して登場です！'
        }[type];
        if (typeLine) lines.push(typeLine);
        if (late && close && scoring) lines.push(behind ? '終盤のチャンス、ここが勝負どころです。' : '終盤、追加点がほしい場面です。');
        else if (scoring) lines.push('得点圏にランナーを置いて、代打の起用です。');
        if (last) lines.push('これでベンチの野手は使い切りました。');
        this.say(lines, { excited: type === '代打の切り札' || (late && close && scoring) });
    },

    // 守備固めの実況
    // opts: { mine（あなたのチーム）, team, players: [{ name, pos, type }], lead（守る側のリード）, queue }
    defensiveSub({ mine = true, team = '', players = [], lead = 0, queue = false } = {}) {
        const lines = [mine ? 'ここで守備固めです。' : `${team}、ここで守備交代。守備固めに入ります。`];
        lines.push(`${players.map(p => `${p.pos}に${p.name}`).join('、')}が入ります。`);
        if (players.length > 1) lines.push(mine ? '内野も外野も、守りを固めました。' : '内野も外野も守りを固めて、逃げ切りを図ります。');
        else if (players[0]) lines.push(players[0].type === '外野の名手' ? '守備範囲の広い、強肩の外野手です。' : 'エラーの少ない、堅実な内野手です。');
        if (lead >= 1 && lead <= 3) lines.push(mine ? `${lead}点のリード、しっかり守りきりたいところです。` : `${lead}点差、ここから追いつけるか。`);
        this.say(lines, { excited: false, queue });
    },

    // 守備固めの選手のファインプレー
    finePlay({ name = '', pos = '', mine = true } = {}) {
        if (mine) this.say([this.pickOne(['抜けるか！？', 'いい当たり！']), `${pos}の${name}、ファインプレー！`, '守備固めが効きました！']);
        else this.say(['いい当たりでしたが……', `${pos}の${name}に好捕されました。`, '守備固めに阻まれました。'], { excited: false });
    },

    // 相手チームの代打（あなたのチームの守り）
    // opts: { team, name, type, scoring（得点圏に走者）, late（最終回以降） }
    cpuPinchHitter({ team = '', name = '', type = '', scoring = false, late = false, replaced = '' } = {}) {
        const lines = [`${team}、ここで代打を送ってきました。`, replaced ? `${replaced}に代わりまして、バッター、${name}。` : `バッター、${name}。`];
        const typeLine = {
            '長距離砲': '一発のある長距離砲です。甘い球は禁物です。',
            '巧打者': 'ミートのうまいバッター。しぶとく粘ってきそうです。',
            '勝負強い': 'チャンスに強いバッターです。ここは要注意。',
            '代打の切り札': '相手の代打の切り札です。'
        }[type];
        if (typeLine) lines.push(typeLine);
        if (scoring) lines.push(late ? '最終回のピンチ、ここは踏ん張りどころです。' : 'ピンチの場面、しっかり抑えたいところです。');
        this.say(lines, { excited: false, queue: true });
    },

    // 相手の代打の結果（打球の実況のあとに続ける）
    cpuPinchResult({ name = '', hit = false } = {}) {
        if (hit) this.say([`代打の${name}に打たれてしまいました。`], { excited: false, queue: true });
        else this.say([this.pickOne([`代打の${name}を打ち取りました！`, '相手の代打策を封じました！'])], { queue: true });
    },

    // 代打がヒットを打ったとき（打球の実況のあとに続ける）
    pinchHitSuccess({ name = '' } = {}) {
        this.say([this.pickOne([`代打の${name}、見事に期待に応えました！`, '代打起用が当たりました！'])], { queue: true });
    },

    // 投手の疲れ（球数がスタミナを超えたとき、一度だけ）
    pitcherTired({ name = '', count = 0 } = {}) {
        this.say([`${name}、これが${count}球目。球威が落ちてきました。`, 'そろそろ交代も考える場面か。'], { excited: false, queue: true });
    },

    // スクイズ失敗の実況（あなたのチームの攻撃）
    // opts: { kind（'home' 本塁でタッチアウト / 'popup' 小フライでダブルプレー）, threeOuts }
    squeezeFail({ kind = 'home', threeOuts = false } = {}) {
        const lines = kind === 'home'
            ? ['スクイズ！', 'しかし打球が強い！ピッチャーが捕って、すぐホームへ！',
                'タッチアウト！三塁ランナー、本塁で刺されました！', 'スクイズ失敗です。']
            : ['スクイズ！', 'あーっと、打ち上げてしまった！小フライ、捕られた！',
                '三塁ランナーは飛び出している！戻れない、ダブルプレー！', 'スクイズ失敗、痛いダブルプレーです。'];
        if (threeOuts) lines.push('スリーアウト、チェンジです。');
        else lines.push(this.pickOne(['チャンスを生かせませんでした。', '作戦は見破られていたか。']));
        this.say(lines, { excited: false });
    },

    // 送りバントでは moved（送られた走者の元の塁）, outs（アウト後）, bases（プレー後の塁）, late（終盤の1点差以内）, diff（あなたから見た点差）も使う
    bunt({ kind = 'sacrifice', runs = 0, walkOff = false, threeOuts = false, runnerHome = false, moved = [], outs = 1, bases = [], late = false, diff = 0 } = {}) {
        if (kind === 'foul') {
            this.say([this.pickOne(['バントはファウル。', '転がせません、ファウルです。'])], { excited: false });
            return;
        }
        if (kind === 'thirdOut') {
            // ツーアウトからのバントで打者が一塁アウト（三塁ランナーの得点は認められない）
            const lines = ['バントは処理されて、一塁アウト！', 'スリーアウト、チェンジです。'];
            if (runnerHome) lines.push('三塁ランナーはホームを踏みましたが、得点は認められません。');
            this.say(lines, { excited: false });
            return;
        }
        if (kind === 'out') {
            const lines = ['バントは処理されて、アウトです。'];
            if (threeOuts) lines.push('スリーアウト、チェンジです。');
            this.say(lines, { excited: false });
            return;
        }
        if (kind === 'sacrifice' && threeOuts && !runs) {
            this.say(['バントで送りましたが、', 'スリーアウト、チェンジです。'], { excited: false });
            return;
        }
        let lines;
        if (kind === 'safety') {
            lines = [this.pickOne(['意表を突いた！セーフティバント！', '三塁線に転がした！']), '一塁セーフ！'];
        } else if (runs > 0) {
            lines = ['スクイズ！', '三塁ランナーがホームイン！'];
        } else {
            // 送りバント（犠牲バント）
            const names = { first: '一', second: '二', third: '三' };
            const where = bases.length === 3 ? '満塁' : bases.map(b => names[b]).join('、') + '塁';
            lines = [this.pickOne(['ピッチャー前に転がした！', '一塁線に転がした！', '三塁線に絶妙なバント！']), '一塁はアウト。'];
            if (moved.length === 2) lines.push('ランナーはそれぞれ進んで、送りバント成功！');
            else if (moved[0] === 'second') lines.push('二塁ランナーは三塁へ。送りバント成功！');
            else lines.push(this.pickOne(['ランナーは二塁へ。きっちり決めた、送りバント成功！', 'ランナーは二塁へ。送りバント成功です！']));
            if (outs === 2) lines.push(`ツーアウト${where}。あとは次のバッターに託します。`);
            else lines.push(`ワンアウト${where}。` + (bases.includes('third') ? '犠牲フライでも1点の場面です。' : '得点圏にランナーを進めました。'));
            if (late) lines.push(diff < 0 ? '1点を追う終盤、手堅い作戦です。' : diff === 0 ? '終盤の同点、1点をもぎ取りにいきます。' : '追加点へ、手堅くいきます。');
            this.say(lines);
            return;
        }
        if (walkOff) lines.push(kind === 'safety' ? 'サヨナラです！' : 'サヨナラスクイズ！', '試合が決まりました！');
        else if (runs > 0) lines.push('1点が入ります！');
        this.say(lines);
    },

    // 敬遠の実況
    // opts: { ours（あなたの打者が歩かされた）, runs, walkOff, loaded }
    // opts（追加）: { team（相手チーム名）, outs, bases（敬遠のあとの塁）, pinch（代打の名前）, inning, tying / goAhead（押し出しの1点が同点・勝ち越し） }
    // 読み上げにかかるおおよその時間（ms）を返す
    // ibbCount（この試合で相手に敬遠された数）, diff（敬遠の前の、あなたから見た点差）, extra（延長）, last（最終回以降）
    intentionalWalk({ ours = true, runs = 0, walkOff = false, loaded = false, team = '', outs = 0, bases = [], pinch = '', pinchType = '', inning = 9, tying = false, goAhead = false, ibbCount = 1, diff = 0, extra = false, last = false } = {}) {
        const names = { first: '一', second: '二', third: '三' };
        const where = bases.length === 3 ? '満塁' : bases.map(b => names[b]).join('、') + '塁';
        const count = outs === 0 ? 'ノーアウト' : outs === 1 ? 'ワンアウト' : 'ツーアウト';
        let lines;
        let excited = true;
        if (ours) {
            // あなたの打者が歩かされた
            const t = team || '相手';
            lines = [this.pickOne(['ここで相手ベンチが動きました。', '相手の監督がベンチを出てきました。', 'おっと、キャッチャーが立ち上がった！'])];
            lines.push(ibbCount >= 2 ? `${t}、この試合${ibbCount}つ目の申告敬遠です！` : this.pickOne([`${t}、申告敬遠です！`, `${t}は申告敬遠を選びました！`]));
            lines.push(!pinch ? this.pickOne(['勝負を避けました！', 'この打者との勝負を避けました！', 'ここは歩かせる作戦です！', 'よほどこのバッターが怖いのでしょう！'])
                : pinchType === '長距離砲' ? `一発のある代打${pinch}との勝負を避けました！`
                : pinchType === '代打の切り札' ? `代打の切り札、${pinch}との勝負を避けました！`
                : `代打${pinch}との勝負を避けました！`);
            if (walkOff) lines.push('押し出しでサヨナラ！', 'まさかの幕切れです！');
            else if (runs > 0) lines.push(tying ? '押し出しで同点！' : goAhead ? '押し出しで勝ち越し！' : '押し出しで1点が入ります！');
            else {
                // 客席の反応（ときどき）
                if (Math.random() < 0.5) lines.push(this.pickOne(['スタンドからはブーイングが起きています。', 'スタンドからため息がもれます。', '勝負してほしかった、という声も聞こえます。']));
                if (bases.length === 3) lines.push(`${count}満塁。`, outs < 2 ? '内野ゴロでホームゲッツーを狙う、満塁策です。' : 'どこでもアウトが取れる、満塁策です。');
                else lines.push(`${count}${where}。`, outs < 2 ? this.pickOne(['ダブルプレーを狙う作戦です。', 'ゲッツーで切り抜けようという作戦です。']) : this.pickOne(['次のバッターとの勝負を選びました。', '一塁を埋めて、守りやすくしました。']));
                // 場面のしめくくり（延長・最終回・点差で変える）
                const scene = extra ? `延長${inning}回` : `${inning}回`;
                if (diff < 0) lines.push(this.pickOne([`${scene}、追いかける展開です。次のバッターで追いつきたい！`, `${-diff}点を追う${scene}、次のバッターに期待がかかります！`]));
                else if (diff === 0) lines.push(this.pickOne([`同点の${scene}、勝ち越しのチャンスは次のバッターに託されました！`, `${scene}の大事な場面、次のバッターに期待がかかります！`]));
                else lines.push(this.pickOne([`リードを広げたい${scene}、次のバッターの出番です！`, `${scene}、ここで追加点がほしいところです！`]));
                // 二、三塁に走者がいれば、ヒット1本で2点入りうる
                if (last && outs < 2 && (diff === 0 || (diff === -1 && bases.includes('second') && bases.includes('third')))) lines.push('一打サヨナラの場面です！');
            }
        } else {
            // あなたの投手が歩かせた（落ち着いた声）
            excited = false;
            lines = ['ここは申告敬遠を選びました。'];
            if (pinch) lines.push(`代打${pinch}との勝負を避けます。`);
            if (runs > 0) lines.push('満塁での敬遠、押し出しで1点を与えました。', tying ? 'これで同点です。' : goAhead ? '勝ち越しを許しました。' : '苦しい選択です。');
            else if (bases.length === 3) lines.push(`${count}満塁。`, outs < 2 ? 'ホームゲッツーを狙う満塁策です。' : 'どこでもアウトが取れる形にしました。');
            else lines.push(`${count}${where}。`, outs < 2 ? 'ゲッツー狙いで、次の打者と勝負です。' : this.pickOne(['一塁を埋めて、次の打者と勝負です。', '無理をせず、次の打者と勝負です。']));
        }
        this.say(lines, { excited });
        // 1文字あたり 落ち着いた声は約0.13秒、盛り上がった声は約0.11秒。文の切れ目に0.3秒
        return Math.round(lines.join('').length * (excited ? 110 : 130) + lines.length * 300);
    },

    // ボークの実況
    // opts: { ours（あなたのチームの攻撃＝相手投手のボーク）, runs, walkOff }
    // opts（追加）: { moved（進んだ走者の元の塁）, outs, pitcher（ボークした投手の名前）, bases（ボークのあとの塁）,
    //               tying / goAhead / first（入った1点が同点・勝ち越し・先制）, late（終盤） }
    // 読み上げにかかるおおよその時間（ms）を返す
    balk({ ours = true, runs = 0, walkOff = false, moved = [], outs = 0, pitcher = '', bases = [], tying = false, goAhead = false, first = false, late = false } = {}) {
        const names = { first: '一', second: '二', third: '三' };
        const where = bases.length === 3 ? '満塁' : bases.length ? bases.map(b => names[b]).join('、') + '塁' : 'ランナーなし';
        const count = outs === 0 ? 'ノーアウト' : outs === 1 ? 'ワンアウト' : 'ツーアウト';
        // 進塁の言い方（走者が1人ならその走者、複数なら「1つずつ」）
        const advance = moved.length === 1
            ? { first: '一塁ランナーは二塁へ。', second: '二塁ランナーは三塁へ。', third: '' }[moved[0]]
            : 'ランナーが1つずつ進みます。';
        let lines;
        let excited = true;
        if (ours) {
            // 相手投手のボーク（あなたの攻撃、盛り上がった声）
            lines = [this.pickOne(['おっと、審判が手を挙げた！', 'あーっと、ここで審判がプレーを止めました！', 'おっと、ピッチャーの動きが止まった！']),
                pitcher ? `ボークです！${pitcher}、痛いボーク！` : 'ボークです！', advance];
            if (walkOff) lines.push('三塁ランナーがホームイン！', 'なんとボークでサヨナラ！試合が決まりました！');
            else if (runs > 0) {
                lines.push(tying ? '三塁ランナーがホームイン！ボークで同点です！' : first ? '三塁ランナーがホームイン！ボークで先制です！' : goAhead ? '三塁ランナーがホームイン！ボークで勝ち越し！' : '三塁ランナーがホームイン！1点が入ります！');
                lines.push('労せずして1点をもらいました！');
            } else {
                lines.push(`${count}${where}。`);
                lines.push(bases.includes('third') ? (outs < 2 ? '犠牲フライでも1点の場面になりました！' : '一打で1点の場面です！') : '得点圏にランナーが進みました！');
                if (late) lines.push('相手バッテリー、終盤に来て動揺しているか！');
            }
        } else {
            // あなたの投手のボーク（落ち着いた声）
            excited = false;
            lines = [this.pickOne(['あーっと、ボークを取られました。', 'おっと、審判が手を挙げました。ボークです。']),
                pitcher ? `${pitcher}、セットポジションで静止できませんでした。` : 'セットポジションで静止できませんでした。', advance];
            if (runs > 0) lines.push(tying ? '三塁ランナーが還って、同点に追いつかれました。' : first ? '三塁ランナーが還って、先制点を与えてしまいました。' : goAhead ? '三塁ランナーが還って、勝ち越しを許しました。' : '三塁ランナーが還って、1点を失いました。', 'もったいない失点です。');
            else lines.push(`${count}${where}。`, bases.includes('third') ? 'ピンチが広がりました。気持ちを切り替えたいところです。' : '得点圏にランナーを進めてしまいました。');
        }
        lines = lines.filter(Boolean);
        this.say(lines, { excited });
        // 1文字あたり 落ち着いた声は約0.13秒、盛り上がった声は約0.11秒。文の切れ目に0.3秒
        return Math.round(lines.join('').length * (excited ? 110 : 130) + lines.length * 300);
    },

    // 牽制の実況
    // opts: { ours（あなたの投手が投げた）, out, base: first/second, threeOuts }
    // 牽制の実況
    // opts: { ours（あなたの投手の牽制）, out, base, threeOuts, gameOver（このアウトで試合終了）, outs（アウト後のアウト数）, pitcher（あなたの投手名）, close（最終回以降で2点差以内） }
    pickoff({ ours = true, out = false, base = 'first', threeOuts = false, gameOver = false, outs = 0, pitcher = '', close = false } = {}) {
        const b = base === 'first' ? '一塁' : '二塁';
        if (!out) {
            this.say([this.pickOne([`${b}へ牽制球。`, `ピッチャー、${b}へ牽制。`]), this.pickOne(['セーフです。', '戻りました、セーフ。'])], { excited: false });
            return;
        }
        if (ours) {
            // あなたの投手が刺した
            const lines = [pitcher ? `${pitcher}、素早く${b}へ牽制！` : `${b}へ牽制！`, 'タッチアウト！'];
            lines.push(base === 'second' ? '得点圏のランナーを牽制で刺しました！' : this.pickOne(['見事な牽制でランナーを刺しました！', 'リードが大きかった、狙いどおりの牽制です！']));
            if (gameOver) lines.push('これでスリーアウト、試合終了！', '最後は牽制で締めくくりました！');
            else if (threeOuts) lines.push(close ? 'ピンチを牽制で切り抜けて、スリーアウト、チェンジ！' : 'スリーアウト、チェンジ！');
            else if (outs === 2) lines.push('これでツーアウト。');
            this.say(lines);
            return;
        }
        // あなたの走者が刺された
        const lines = [`あーっと、${b}へ牽制！`, base === 'second' ? '二塁ランナー、戻れない！タッチアウトです。' : 'ランナー戻れず、タッチアウトです。'];
        if (gameOver) lines.push('これでスリーアウト、試合終了です。', 'まさか牽制で試合が終わってしまいました。');
        else if (threeOuts) lines.push(base === 'second' ? '得点圏のランナーを失って、スリーアウト、チェンジです。' : 'スリーアウト、チェンジです。');
        else if (base === 'second') lines.push('得点圏のランナーがいなくなりました。');
        else lines.push(this.pickOne(['リードが大きすぎたか。', 'もったいない走塁ミスです。']));
        this.say(lines, { excited: false });
    },

    // 暴投の実況
    // opts: { ours（あなたのチームの攻撃＝相手の暴投）, runs, walkOff }
    // opts（追加）: { moved（進んだ走者の元の塁）, outs, pitcher（投げた投手の名前）, pitchName（変化球ならその名前）, bases（暴投のあとの塁）,
    //               tying / goAhead / first（入った1点が同点・勝ち越し・先制）, late（終盤） }
    // 読み上げにかかるおおよその時間（ms）を返す
    wildPitch({ ours = true, runs = 0, walkOff = false, moved = [], outs = 0, pitcher = '', pitchName = '', bases = [], tying = false, goAhead = false, first = false, late = false } = {}) {
        const names = { first: '一', second: '二', third: '三' };
        const where = bases.length === 3 ? '満塁' : bases.length ? bases.map(b => names[b]).join('、') + '塁' : 'ランナーなし';
        const count = outs === 0 ? 'ノーアウト' : outs === 1 ? 'ワンアウト' : 'ツーアウト';
        // 進塁の言い方（走者が1人ならその走者、複数なら「それぞれ進む」）。三塁走者だけなら生還の文で伝える
        const advance = moved.length === 1
            ? { first: '一塁ランナーは二塁へ。', second: '二塁ランナーは三塁へ。', third: '' }[moved[0]]
            : 'ランナーはそれぞれ進みます。';
        // どんな球がそれたか（変化球はワンバウンド、直球は抜けた球）
        const ball = pitchName ? `${pitchName}がワンバウンド、キャッチャーが止められない！` : '投球が高く抜けた！キャッチャーが捕れない！';
        let lines;
        let excited = true;
        if (ours) {
            // 相手投手の暴投（あなたの攻撃、盛り上がった声）
            lines = [this.pickOne(['あーっと、ワイルドピッチ！', '投球がそれた！暴投！']), ball, advance];
            if (walkOff) lines.push('三塁ランナーがホームイン！', '暴投でサヨナラ！試合が決まりました！');
            else if (runs > 0) {
                lines.push(tying ? '三塁ランナーがホームイン！暴投で同点です！' : first ? '三塁ランナーがホームイン！暴投で先制です！' : goAhead ? '三塁ランナーがホームイン！暴投で勝ち越し！' : '三塁ランナーがホームイン！1点が入ります！');
                if (pitcher) lines.push(`${pitcher}、手痛い暴投です。`);
            } else {
                lines.push(`${count}${where}。`);
                lines.push(bases.includes('third') ? (outs < 2 ? '犠牲フライでも1点の場面になりました！' : '一打で1点の場面です！') : '得点圏にランナーが進みました！');
                if (late && pitcher) lines.push(`${pitcher}、終盤に来て制球が乱れています！`);
            }
        } else {
            // あなたの投手の暴投（落ち着いた声）
            excited = false;
            lines = [this.pickOne(['あーっと、暴投です。', '投球が大きくそれました。']), pitchName ? `${pitchName}がワンバウンドして、後ろにそれました。` : '投球が抜けて、後ろにそれました。', advance];
            if (runs > 0) lines.push(tying ? '三塁ランナーが還って、同点に追いつかれました。' : first ? '三塁ランナーが還って、先制点を与えてしまいました。' : goAhead ? '三塁ランナーが還って、勝ち越しを許しました。' : '三塁ランナーが還って、1点を失いました。', pitcher ? `${pitcher}、悔やまれる一球です。` : '悔やまれる一球です。');
            else lines.push(`${count}${where}。`, bases.includes('third') ? '三塁にランナーを進めてしまいました。ピンチが広がります。' : '得点圏にランナーを進めてしまいました。');
        }
        lines = lines.filter(Boolean);
        this.say(lines, { excited });
        // 1文字あたり 落ち着いた声は約0.13秒、盛り上がった声は約0.11秒。文の切れ目に0.3秒
        return Math.round(lines.join('').length * (excited ? 110 : 130) + lines.length * 300);
    },

    // 振り逃げの実況
    // opts: { ours（あなたの打者が振り逃げ）, runs（押し出し）, walkOff }
    // 振り逃げを試みたが、一塁でアウトになって三振（振り逃げ三振）
    // opts: { ours（あなたのチームの打者）, outs（このアウトで何アウトか）, loaded }
    droppedThirdOut({ ours = true, outs = 1 } = {}) {
        const end = outs >= 3 ? 'スリーアウト、チェンジです。' : null;
        if (ours) {
            const lines = ['空振り三振！', 'あっと、ボールがこぼれた！バッター走ります！',
                'しかしキャッチャーが拾って一塁へ、アウト！', '振り逃げならず、三振です。'];
            if (end) lines.push(end);
            this.say(lines, { excited: false });
            return;
        }
        const lines = ['空振り三振！', 'ボールがこぼれて、バッターが走る！',
            'キャッチャー落ち着いて拾って一塁へ、アウト！', this.pickOne(['振り逃げを許しません！', 'しっかり三振を取り切りました！'])];
        if (end) lines.push('スリーアウト、チェンジ！');
        this.say(lines);
    },

    droppedThird({ ours = true, runs = 0, walkOff = false } = {}) {
        if (ours) {
            const lines = ['空振り三振！', 'あーっと、キャッチャーが後ろにそらした！', '走る走る！振り逃げ！一塁セーフ！'];
            if (walkOff) lines.push('振り逃げでサヨナラ！', '試合が決まりました！');
            else if (runs > 0) lines.push(`その間に${runs}点が入ります！`);
            this.say(lines);
            return;
        }
        const lines = ['空振り三振、と思ったら、', 'キャッチャーがそらしました。', '振り逃げで一塁セーフです。'];
        if (runs > 0) lines.push(`${runs}点を失いました。`);
        this.say(lines, { excited: false });
    },

    // エラーの実況
    // opts: { ours（あなたのチームの攻撃＝相手のエラー）, kind: ground/fly, direction, runs, walkOff }
    error({ ours = true, kind = 'ground', direction = null, runs = 0, walkOff = false } = {}) {
        const fielder = kind === 'fly'
            ? this.fieldSide(direction)
            : direction === null || direction === undefined
                ? this.pickOne(['ショート', 'セカンド', 'サード'])
                : direction < -20 ? 'サード' : direction < 0 ? 'ショート' : direction < 20 ? 'セカンド' : 'ファースト';
        const miss = kind === 'fly'
            ? this.pickOne([`${fielder}が落球！`, `${fielder}、まさかのバンザイ！`])
            : this.pickOne([`${fielder}がファンブル！`, `${fielder}、打球をはじいた！`, `${fielder}の送球がそれた！`]);
        if (ours) {
            const lines = ['あーっと！', miss, 'エラーで出塁！'];
            if (walkOff) lines.push('サヨナラエラー！', '試合が決まりました！');
            else if (runs > 0) lines.push(`その間にランナーがホームイン！${runs}点が入ります！`);
            this.say(lines);
            return;
        }
        const lines = [`あーっと、${miss.replace('！', '。')}`, 'エラーでランナーが出ます。'];
        if (runs > 0) lines.push(`${runs}点を失いました。`);
        this.say(lines, { excited: false });
    },

    // 犠牲フライの実況
    // opts: { ours（あなたのチームの攻撃）, direction, walkOff }
    sacFly({ ours = true, direction = null, walkOff = false } = {}) {
        const side = this.fieldSide(direction);
        if (ours) {
            const lines = [
                this.pickOne(['打ち上げた！', `${side}へ高いフライ！`]),
                `${side}が捕って、三塁ランナーがタッチアップ！`,
                'ホームイン！犠牲フライ！'
            ];
            if (walkOff) lines.push('サヨナラ犠牲フライ！', '試合が決まりました！');
            else lines.push('1点が入ります！');
            this.say(lines);
            return;
        }
        this.say([`${side}フライ。`, '三塁ランナーがタッチアップして、ホームイン。', '犠牲フライで1点を失いました。'], { excited: false });
    },

    // タッチアップの実況（犠牲フライ以外）
    // opts: { ours（あなたのチームの走者）, base: third（二塁から三塁へ）/ home（ホームでアウト）, out, direction, threeOuts }
    tagUp({ ours = true, base = 'third', out = false, direction = null, threeOuts = false } = {}) {
        const side = this.fieldSide(direction);
        if (base === 'third') {
            if (ours) {
                this.say([`${side}へフライ。`, '捕った！二塁ランナー、タッチアップ！', '三塁へ滑り込んで、セーフ！', 'チャンスが広がりました！']);
            } else {
                this.say([`${side}フライ。`, '二塁ランナーがタッチアップして、三塁へ進みました。'], { excited: false });
            }
            return;
        }
        // ホームでタッチアウト
        if (ours) {
            const lines = [`${side}へフライ。`, '三塁ランナー、タッチアップ！', 'ホームへ突っ込む！', 'あーっと、タッチアウト！', '好返球に阻まれました。'];
            if (threeOuts) lines.push('スリーアウト、チェンジです。');
            this.say(lines, { excited: false });
            return;
        }
        const lines = [`${side}が捕って、バックホーム！`, 'タッチアウト！', 'レーザービームで三塁ランナーを刺しました！'];
        if (threeOuts) lines.push('ダブルプレーで、スリーアウト、チェンジ！');
        else lines.push('ダブルプレー！');
        this.say(lines);
    },

    // ヒットで先の塁を狙った走者がホームへ突っ込んだときの実況（ヒットの実況のあとに続ける）
    // opts: { ours（あなたのチームの走者）, out, from: second/first, walkOff, threeOuts }
    // 走者のホーム突入。out のときは走塁死
    // opts: { ours（あなたの攻撃）, out, from, walkOff, threeOuts, gameOver（このアウトで試合終了）, outs（アウト後）,
    //         tying / goAhead（アウトになったのが同点・勝ち越しの走者）, close（最終回以降で2点差以内） }
    runnerHome({ ours = true, out = false, from = 'second', walkOff = false, threeOuts = false, gameOver = false, outs = 1, tying = false, goAhead = false, close = false } = {}) {
        const who = from === 'first' ? '一塁ランナー' : '二塁ランナー';
        const runner = tying ? '同点のランナー' : goAhead ? '勝ち越しのランナー' : '';
        if (out) {
            if (ours) {
                const lines = [`${who}、三塁を回ってホームへ！`, 'バックホーム！', 'あーっと、タッチアウト！'];
                lines.push(runner ? `${runner}が本塁で憤死です。` : '本塁憤死です。');
                if (gameOver) lines.push('これでスリーアウト、試合終了です。', 'あと一歩、ホームが遠かった。');
                else if (threeOuts) lines.push(close ? '惜しい走塁、スリーアウト、チェンジです。' : 'スリーアウト、チェンジです。');
                else if (outs === 2) lines.push(this.pickOne(['これでツーアウト。', 'ツーアウトとなりました。']));
                else lines.push(this.pickOne(['ここは三塁で止まるべきだったか。', '積極的な走塁でしたが、裏目に出ました。']));
                this.say(lines, { excited: false, queue: true });
            } else {
                const lines = [`${who}がホームを狙う！`, 'バックホーム！', 'タッチアウト！'];
                lines.push(runner ? `${runner}を本塁で刺しました！` : '見事な返球でランナーを刺しました！');
                if (gameOver) lines.push('これでスリーアウト、試合終了！', '最後はバックホームで締めくくりました！');
                else if (threeOuts) lines.push(close ? '好返球でピンチをしのいで、スリーアウト、チェンジ！' : 'スリーアウト、チェンジ！');
                else if (outs === 2) lines.push('これでツーアウトです。');
                else lines.push(this.pickOne(['外野からのストライク返球です！', '1点を防ぎました！']));
                this.say(lines, { queue: true });
            }
            return;
        }
        if (ours) {
            const lines = [`${who}も三塁を回る！`, 'ホームへ滑り込んで、セーフ！'];
            if (walkOff) lines.push('サヨナラ！', '試合が決まりました！');
            else lines.push('もう1点追加です！');
            this.say(lines, { queue: true });
        } else {
            this.say([`${who}も一気にホームイン。`, 'さらに1点を失いました。'], { excited: false, queue: true });
        }
    },

    // 打者走者の走塁死（シングルで二塁を狙ってタッチアウト）。opts は runnerHome と同じ
    stretchOut({ ours = true, threeOuts = false, gameOver = false, outs = 1, close = false, runs = 0 } = {}) {
        if (ours) {
            const lines = ['バッター、一塁を回って二塁へ！', '外野から送球、', 'あーっと、タッチアウト！', '二塁を欲張りました。'];
            if (runs > 0) lines.push(`得点は認められて、${runs}点が入っています。`);
            if (gameOver) lines.push('これでスリーアウト、試合終了です。', '最後は走塁死で、反撃も及びませんでした。');
            else if (threeOuts) lines.push(close ? '大事な場面で走塁ミス、スリーアウト、チェンジです。' : 'スリーアウト、チェンジです。');
            else if (outs === 2) lines.push('これでツーアウト。ランナーがいなくなりました。');
            else lines.push(this.pickOne(['もったいない走塁です。', '一塁で止まっておくべきでした。']));
            this.say(lines, { excited: false, queue: true });
            return;
        }
        const lines = ['バッター、二塁を狙う！', '外野から矢のような送球！', 'タッチアウト！', '打者走者を二塁で刺しました！'];
        if (runs > 0) lines.push(`${runs}点は入りましたが、ランナーは消しました。`);
        if (gameOver) lines.push('これでスリーアウト、試合終了！', '最後は外野の好返球でゲームセットです！');
        else if (threeOuts) lines.push(close ? '好返球でピンチの芽を摘んで、スリーアウト、チェンジ！' : 'スリーアウト、チェンジ！');
        else if (outs === 2) lines.push('これでツーアウトです。');
        else lines.push('外野の好守備です！');
        this.say(lines, { queue: true });
    },

    // 相手の送りバント
    // opts: { team, success, moved（送られた走者の元の塁）, forced（失敗で封殺された塁 second/third。小フライなら null）,
    //         outs（アウト後）, bases（プレー後の塁）, late（終盤の1点差以内）, diff（あなたから見た点差） }
    // 読み上げにかかるおおよその時間（ms）を返す（次の打者へ進むのを待つため）
    cpuBunt({ team = '', success = true, moved = [], forced = null, outs = 1, bases = [], late = false, diff = 0 } = {}) {
        const names = { first: '一', second: '二', third: '三' };
        const where = bases.length ? (bases.length === 3 ? '満塁' : bases.map(b => names[b]).join('、') + '塁') : 'ランナーなし';
        const count = outs === 1 ? 'ワンアウト' : 'ツーアウト';
        let lines;
        let excited = true;
        if (success) {
            excited = false;
            lines = [`${team}、ここは送りバント。`, '一塁はアウト。'];
            if (moved.length === 2) lines.push('ランナーはそれぞれ進みました。');
            else if (moved[0] === 'second') lines.push('二塁ランナーは三塁へ。');
            else lines.push('一塁ランナーは二塁へ。');
            lines.push(`${count}${where}。` + (bases.includes('third') ? '外野フライでも1点の場面です。' : '得点圏です。'));
            if (late) lines.push(diff > 0 ? '1点を返そうと、手堅く送ってきました。' : diff === 0 ? '終盤の同点、1点を取りにきています。' : '追加点を狙ってきました。');
        } else if (forced) {
            const b = forced === 'third' ? '三塁' : '二塁';
            lines = [`${team}、送りバント。`, `しかし素早く${b}へ送球、フォースアウト！`, 'バント失敗、先のランナーを封殺しました！', `${count}${where}です。`];
        } else {
            lines = [`${team}、送りバント。`, 'あーっと、小フライ！キャッチャーが捕りました！', 'バント失敗、ランナーは進めません。', `${count}${where}です。`];
        }
        this.say(lines, { excited });
        // 1文字あたり 落ち着いた声は約0.13秒、盛り上がった声は約0.11秒。文の切れ目に0.3秒
        const chars = lines.join('').length;
        return Math.round(chars * (excited ? 110 : 130) + lines.length * 300);
    },

    // 進塁打（内野ゴロの間に走者が進む）
    // opts: { ours（あなたの攻撃）, kind: score（三塁走者生還）/ third（二塁→三塁）/ second（一塁→二塁）, direction,
    //         walkOff, outs（アウト後）, tying / goAhead（同点・勝ち越しの1点）, late（終盤）, scoring（得点圏に走者が残る） }
    //         first（試合最初の得点）, bases（プレー後に走者のいる塁）
    advanceOnOut({ ours = true, kind = 'third', direction = null, walkOff = false, outs = 1, tying = false, goAhead = false, late = false, first = false, bases = [] } = {}) {
        const names = { first: '一', second: '二', third: '三' };
        const where = bases.length === 3 ? '満塁' : bases.map(b => names[b]).join('、') + '塁';
        const fielder = direction === null || direction === undefined
            ? this.pickOne(['セカンド', 'ショート', 'ファースト'])
            : direction < -20 ? 'サード' : direction < 0 ? 'ショート' : direction < 20 ? 'セカンド' : 'ファースト';
        const count = outs === 1 ? 'ワンアウト' : 'ツーアウト';
        if (ours) {
            const lines = [`${fielder}ゴロ。一塁はアウト。`];
            if (kind === 'score') {
                lines.push('その間に三塁ランナーがホームイン！', '内野ゴロの間に1点！');
                if (walkOff) lines.push('サヨナラ！', '最後は内野ゴロの間に決めました！');
                else if (tying) lines.push('同点に追いつきました！');
                else if (first) lines.push('先制点です！');
                else if (goAhead) lines.push(late ? '終盤に大きな勝ち越し点です！' : '勝ち越しました！');
                else lines.push('アウトひとつと引き換えに、きっちり1点です。');
                this.say(lines);
                return;
            }
            if (kind === 'third') {
                lines.push('その間に二塁ランナーは三塁へ。', direction !== null && direction > 0 ? '右方向へ転がして、きっちり進塁打です！' : 'しぶとく進塁打です！');
                lines.push(outs === 1 ? `ワンアウト${where}。犠牲フライでも1点の場面です。` : `ツーアウト${where}。あと一本がほしいところです。`);
            } else {
                lines.push('その間に一塁ランナーは二塁へ。', '進塁打で、得点圏にランナーを進めました。', `${count}${where}です。`);
            }
            this.say(lines, { excited: false });
            return;
        }
        // 相手の進塁打（落ち着いた声）
        const lines = [`${fielder}ゴロ。一塁でアウトにしました。`];
        if (kind === 'score') {
            lines.push('しかし、その間に三塁ランナーがホームイン。');
            lines.push(tying ? '同点に追いつかれました。' : first ? '先制点を許しました。' : goAhead ? '勝ち越しを許しました。' : '内野ゴロの間に1点を失いました。');
        } else if (kind === 'third') {
            lines.push('その間に、二塁ランナーは三塁へ進みました。', `${count}${where}。${outs === 1 ? '外野フライでも1点の場面、気をつけたいところです。' : 'ここはしのぎたいところです。'}`);
        } else {
            lines.push('その間に、一塁ランナーは二塁へ。', `${count}${where}。得点圏にランナーを進められました。`);
        }
        this.say(lines, { excited: false });
    },

    // サヨナラ勝ちで試合が終わったときの締めの実況（プレーの実況のあとに続ける）
    // opts: { team（あなたのチーム名）, home, away（最終スコア）, inning, extra（延長か） }
    // flip: 決めた一打がリードされた状態からの逆転, comeback: 試合中に一度でもリードされていた, deficit: 最大の点差
    // シーズンが終わったときのMVPの発表。line: 成績の1行、titles: 取ったタイトル
    mvp({ label = 'リーグMVP', name = '', team = '', kind = 'bat', titles = [], line = '', champion = false } = {}) {
        const lines = [champion ? 'そして、今シーズンのリーグMVPが決まりました！' : `${team}の、今シーズンのチームMVPを発表します。`];
        lines.push(titles.length >= 3 ? `${titles.join('、')}の${titles.length === 3 ? '三' : '四'}冠に輝いた、${name}です！`
            : titles.length === 2 ? `${titles.join('と')}の二冠に輝いた、${name}です！`
            : titles.length === 1 ? `${titles[0]}を獲得した、${name}です！`
            : kind === 'pit' ? `マウンドでチームを支えた、${name}です！` : `打線を引っ張った、${name}です！`);
        lines.push(`成績は、${line.replace(/　/g, '、')}。`);
        lines.push(this.pickOne(champion
            ? ['優勝の立役者です！', '文句なしの選出です！']
            : ['来シーズンもこの活躍に期待です！', 'チームを最後まで引っ張りました！']));
        this.say(lines, { excited: champion, queue: true });
    },

    // シーズン優勝。titles: [{label, name, value}]（あなたのチームの選手が取った打撃タイトル）
    championship({ team = '', record = '', won = true, draw = false, home = 0, away = 0, titles = [] } = {}) {
        const lines = won
            ? ['試合終了！', `${home}対${away}で最終戦を制し、${team}、リーグ優勝！`]
            : draw
                ? ['試合終了！', `最終戦は引き分けでしたが、${team}、リーグ優勝が決まりました！`]
                : ['試合終了！', `最終戦は落としましたが、${team}、リーグ優勝が決まりました！`];
        lines.push(`シーズン${record}、堂々の優勝です！`);
        lines.push(this.pickOne(['ベンチから選手たちが飛び出してきました！', 'マウンドの周りに歓喜の輪ができています！', 'スタンドは総立ち、大歓声です！']));
        lines.push(this.pickOne(['監督が宙に舞います！ 1回、2回、3回！', 'さあ胴上げです！ 監督の体が高く舞い上がります！']));
        // 同じ選手が二つ以上取ったら「二冠」「三冠王」
        const byName = {};
        titles.forEach(t => { (byName[t.name] = byName[t.name] || []).push(t.label); });
        Object.entries(byName).forEach(([name, labels]) => {
            const batting = labels.every(l => ['首位打者', '本塁打王', '打点王'].includes(l));
            if (labels.length === 3 && batting) lines.push(`${name}は三冠王に輝きました！`);
            else if (labels.length >= 3) lines.push(`${name}は${labels.join('、')}の${labels.length === 3 ? '三' : '四'}冠です！`);
            else lines.push(`${name}は${labels.join('と')}${labels.length === 2 ? 'の二冠です！' : 'のタイトルを手にしました！'}`);
        });
        lines.push(this.pickOne(['長いシーズン、本当におめでとうございます！', '最高のシーズンになりました！', '笑顔と歓声に包まれた、優勝の瞬間でした！']));
        this.say(lines, { excited: true });
        return Math.round(lines.join('').length * 110 + lines.length * 300);
    },

    walkOffWin({ team = '', home = 0, away = 0, inning = 9, extra = false, flip = false, comeback = false, deficit = 0, shutout = false, noHitter = false, perfect = false, retired = 27 } = {}) {
        const kind = flip ? '逆転サヨナラ勝ち' : 'サヨナラ勝ち';
        const lines = [
            '試合終了！',
            extra ? `延長${inning}回、${team}が${kind}！` : `${team}、劇的な${kind}！`,
            `最終スコアは、${home}対${away}！`,
            this.pickOne(['スタンドは総立ちです！', 'ベンチから選手が飛び出してきました！', 'ホームベース付近は歓喜の輪です！']),
            this.pickOne(['最後まで諦めない野球が実を結びました！', '見事な幕切れでした！', '球場が一つになった瞬間です！'])
        ];
        if (home - away === 1) lines.splice(3, 0, '1点差の接戦を制しました！');
        if (comeback && deficit >= 2) lines.splice(3, 0, `最大${deficit}点のビハインドをはね返しました！`);
        if (perfect) lines.splice(3, 0, `しかも完全試合！相手打者${retired}人を一人も塁に出しませんでした！`);
        else if (noHitter) lines.splice(3, 0, '投手陣はノーヒットノーラン！ヒット1本も許しませんでした！');
        else if (shutout) lines.splice(3, 0, '投手陣も最後まで0点に抑えて、完封です！');
        this.say(lines, { queue: true });
    },

    // 延長戦に入るときの実況（プレーの実況のあとに続ける）
    // opts: { inning（これから始まる回）, first（延長に入る最初の回）, final（最後の回） }
    // tiebreak: タイブレークで行う
    extraInnings({ inning = 10, first = true, final = false, tiebreak = false } = {}) {
        const lines = first
            ? ['同点のまま、試合は延長戦に突入します！',
                tiebreak ? 'ここからはタイブレーク！ノーアウト一塁二塁から攻撃が始まります！' : `延長${inning}回表、さあ、ここからが勝負です！`]
            : [`延長${inning}回に入ります。`, this.pickOne(['まだ決着がつきません！', '両チーム、一歩も譲りません！'])];
        if (final) lines.push(`この${inning}回が最後のイニングです！`);
        this.say(lines, { queue: true });
    },

    // ノーヒットノーラン（完全試合）目前の実況
    // opts: { outsLeft（あと何人：3 か 1）, perfect（走者も出していない）, inning }
    noHitWatch({ outsLeft = 3, perfect = false, inning = 9 } = {}) {
        const feat = perfect ? '完全試合' : 'ノーヒットノーラン';
        const lines = outsLeft === 1
            ? [`ツーアウト！${feat}まで、あと一人！`,
                this.pickOne(['スタンドは総立ちです！', '球場全体が固唾をのんで見守っています！'])]
            : [`${inning}回表、ここまで相手打線をノーヒットに抑えています！`,
                `${feat}まで、あと3人！`,
                this.pickOne(['大記録へ、最後のイニングです！', '球場の空気が変わってきました！'])];
        this.say(lines, { queue: true });
    },

    // 終盤に相手の初ヒットが出て、ノーヒットノーランが途切れたときの実況
    noHitBroken({ inning = 7, perfect = false } = {}) {
        this.say([
            `${inning}回、ついに初ヒットを許しました！`,
            perfect ? 'ここまでの完全試合ペース、ここで途切れました。' : 'ノーヒットノーランの夢は、ここで途切れました。',
            this.pickOne(['それでもここまで見事なピッチングでした！', '気持ちを切り替えて、次のバッターです！'])
        ], { excited: false, queue: true });
    },

    // タイブレークの回の始まり（無死一・二塁）の実況
    // opts: { inning, top（表か）, team（攻撃するチーム）, mine（あなたのチームの攻撃か） }
    tiebreak({ inning = 10, top = true, team = '', mine = false } = {}) {
        const lines = [
            `延長${inning}回${top ? '表' : '裏'}、タイブレーク。`,
            `${team}の攻撃は、ノーアウト一塁二塁から始まります！`,
            mine
                ? this.pickOne(['まずはランナーを進めたいところ！', 'ここで1点取れば勝利が見えてきます！'])
                : this.pickOne(['ここは何とか0点に抑えたい！', '守り切れるか、大事な守りです！'])
        ];
        this.say(lines, { queue: true });
    },

    // 引き分けで試合が終わったときの締めの実況
    // opts: { inning, extra（延長戦をしたか） }
    drawGame({ inning = 9, extra = false } = {}) {
        const lines = extra
            ? ['試合終了。', `延長${inning}回、決着はつかず、引き分けです。`, '両チーム譲らない熱戦でした。']
            : ['試合終了。', `${inning}回を終わって同点、引き分けです。`];
        this.say(lines, { excited: false, queue: true });
    },

    // コールドゲームで試合が終わったときの締めの実況
    // opts: { won（あなたのチームの勝ち）, team, home, away, inning, shutout, comeback }
    // topOnly: 表の攻撃が終わった時点で決まった（裏の攻撃はなし）
    calledGame({ won = true, team = '', home = 0, away = 0, inning = 5, shutout = false, comeback = false, topOnly = false, noHitter = false, perfect = false } = {}) {
        const when = `${inning}回${topOnly ? '表' : ''}終了`;
        if (won) {
            const lines = [
                `${when}、ここで試合終了！`,
                `${home}対${away}、${team}のコールド勝ちです！`,
                this.pickOne(['打線が爆発しました！', '打って打って打ちまくりました！', '猛攻で試合を決めました！'])
            ];
            if (comeback) lines.push('リードを許してからの大逆転、そしてコールド勝ちです！');
            if (perfect) lines.push('しかも投げては完全試合！相手打者を一人も塁に出しませんでした！');
            else if (noHitter) lines.push('しかも投げてはノーヒットノーラン！ヒット1本も許しませんでした！');
            else if (shutout) lines.push('投げても相手を0点に抑える、完璧な試合運びでした！');
            lines.push('圧勝です！');
            this.say(lines, { queue: true });
            return;
        }
        this.say([
            `${when}、ここで試合終了です。`,
            `${away}対${home}、コールド負けとなりました。`,
            '相手打線の勢いを止められませんでした。',
            '次の試合で巻き返しましょう。'
        ], { excited: false, queue: true });
    },

    // 完封勝ち（相手を0点に抑えた勝ち。サヨナラ以外）で試合が終わったときの締めの実況
    // opts: { team, home, extra, inning, noHitter（ヒットも許さなかった） }
    shutoutWin({ team = '', home = 0, extra = false, inning = 9, noHitter = false, perfect = false, retired = 27 } = {}) {
        if (perfect) {
            this.say([
                '試合終了！',
                'やりました！完全試合達成！',
                `相手打者${retired}人、一人のランナーも許しませんでした！`,
                `${team}投手陣、パーフェクトピッチング！`,
                `最終スコアは、${home}対0！`,
                'まさに歴史的な瞬間です！スタンドは大歓声に包まれています！'
            ], { queue: true });
            return;
        }
        const lines = noHitter
            ? [
                '試合終了！',
                'やりました！ノーヒットノーラン達成！',
                `${team}投手陣、相手にヒット1本も許しませんでした！`,
                `最終スコアは、${home}対0！`,
                '歴史に残る快投です！'
            ]
            : [
                '試合終了！',
                extra ? `延長${inning}回、${team}が完封勝ち！` : `${team}、完封勝ち！`,
                `最終スコアは、${home}対0！`,
                this.pickOne(['相手打線に最後までホームを踏ませませんでした！', '最後まで1点も与えない、見事なピッチングでした！', '守り勝った試合です！']),
                home === 1 ? '虎の子の1点を守り切りました！' : this.pickOne(['投打がかみ合った快勝です！', 'スコアボードに0が並びました！'])
            ];
        this.say(lines, { queue: true });
    },

    // サヨナラ以外の逆転勝ちで試合が終わったときの締めの実況
    // opts: { team, home, away, deficit（最大の点差）, extra, inning }
    comebackWin({ team = '', home = 0, away = 0, deficit = 1, extra = false, inning = 9 } = {}) {
        const lines = [
            '試合終了！',
            extra ? `延長${inning}回の熱戦、${team}が逆転勝ち！` : `${team}、見事な逆転勝ち！`,
            `最終スコアは、${home}対${away}！`,
            deficit >= 3 ? `一時は${deficit}点差をつけられながら、大逆転です！` : deficit === 2 ? '2点のビハインドをひっくり返しました！' : 'リードを許しながらも、粘って試合をひっくり返しました！',
            this.pickOne(['諦めない気持ちが勝利を呼び込みました！', 'チーム一丸となってつかんだ勝利です！', '終盤まで目が離せない試合でした！'])
        ];
        this.say(lines, { queue: true });
    },

    // ゲッツー崩しの実況
    // opts: { ours（あなたのチームの走者が崩した）, direction }
    breakUpDoublePlay({ ours = true, direction = null } = {}) {
        const fielder = direction === null || direction === undefined
            ? this.pickOne(['ショート', 'セカンド'])
            : direction < 0 ? 'ショート' : 'セカンド';
        if (ours) {
            this.say([
                `${fielder}ゴロ！ゲッツーコース！`,
                '一塁ランナー、二塁へ猛烈なスライディング！',
                '送球が遅れた！一塁セーフ！',
                '体を張ったゲッツー崩し！ランナーが残りました！'
            ]);
            return;
        }
        this.say([
            `${fielder}ゴロ、二塁はアウト。`,
            'しかしランナーのスライディングで送球が遅れて、一塁はセーフ。',
            'ゲッツーは取れませんでした。'
        ], { excited: false });
    },

    // 挟殺プレーの実況
    // opts: { ours（あなたのチームの走者が挟まれた）, out, walkOff, threeOuts }
    rundown({ ours = true, out = true, walkOff = false, threeOuts = false } = {}) {
        if (out) {
            if (ours) {
                const lines = ['内野ゴロ。', 'あっと、三塁ランナーが飛び出した！', '三本間に挟まれました。', '粘りましたが、タッチアウト。'];
                if (threeOuts) lines.push('スリーアウト、チェンジです。');
                this.say(lines, { excited: false });
            } else {
                const lines = ['内野ゴロ！', '三塁ランナーが飛び出した！', '三本間で挟んだ！挟殺プレー！', '追い込んで、タッチアウト！'];
                if (threeOuts) lines.push('スリーアウト、チェンジ！');
                this.say(lines);
            }
            return;
        }
        if (ours) {
            const lines = ['三塁ランナーが三本間に挟まれた！', 'あーっと、送球がそれた！', 'その間にホームイン！'];
            if (walkOff) lines.push('挟殺プレーの間にサヨナラ！', '試合が決まりました！');
            else lines.push('1点が入ります！');
            this.say(lines);
            return;
        }
        this.say(['三本間で挟みましたが、', '送球がそれて、ホームインを許しました。', '1点を失いました。'], { excited: false });
    },

    // ダブルプレーの実況
    // opts: { ours（あなたの守備が取った）, direction（打球方向。わからなければ null）, threeOuts }
    doublePlay({ ours = true, direction = null, threeOuts = false } = {}) {
        const fielder = direction === null || direction === undefined
            ? this.pickOne(['ショート', 'セカンド'])
            : direction < -20 ? 'サード' : direction < 0 ? 'ショート' : direction < 20 ? 'セカンド' : 'ファースト';
        if (ours) {
            const lines = [
                this.pickOne(['打たせて取った！', '内野ゴロ！']),
                `${fielder}が捕って、二塁へ、一塁へ！`,
                this.pickOne(['ダブルプレー！', 'ゲッツー成立！'])
            ];
            if (threeOuts) lines.push('ピンチを切り抜けました！スリーアウト、チェンジ！');
            this.say(lines);
            return;
        }
        const lines = ['あーっと、内野ゴロ。', `${fielder}から二塁、一塁と渡って、ダブルプレーです。`];
        if (threeOuts) lines.push('スリーアウト、チェンジです。');
        this.say(lines, { excited: false });
    },

    // ホームランの実況
    // opts: { cpu, runs, distance, count, walkOff, just }
    // swing: 点が入って試合がどう動いたか（'tie' 同点 / 'ahead' 勝ち越し / 'flip' 逆転）
    // batter: { name, slot（打順）, pinch（代打）, h, hr, ab（この打席の前までの成績） }。試合のときだけ
    homeRun({ cpu = false, runs = 1, distance = 0, count = 0, walkOff = false, just = false, swing = null, inning = 9, extra = false, batter = null } = {}) {
        const name = batter ? batter.name : '';
        const hrToday = batter ? batter.hr + 1 : 0; // この一発で今日何本目か
        if (cpu && runs === 4) {
            // 相手の満塁ホームラン
            const lines = ['あーっと、打たれました。', name ? `${name}に満塁ホームランです。` : '満塁ホームランです。', '一挙4点を失いました。'];
            if (swing === 'flip') lines.push('この一発で逆転を許しました。');
            else if (swing === 'ahead') lines.push('勝ち越しを許してしまいました。');
            else if (swing === 'tie') lines.push('同点に追いつかれました。');
            else lines.push(this.pickOne(['重い4点です。', '痛すぎる一発です。']));
            this.say(lines, { excited: false });
            return;
        }
        if (cpu) {
            const lines = [this.pickOne([
                'あーっと、打たれました。ホームランです。',
                '痛い一発を浴びました。',
                'これは入ってしまいました。'
            ])];
            if (name) {
                lines.push(hrToday >= 2 ? `${name}には今日${hrToday}本目のホームランを許しました。`
                    : batter.pinch ? `代打の${name}に、一発を浴びました。`
                    : batter.slot === 4 ? `4番の${name}に、手痛い一発です。` : `${batter.slot}番、${name}に一発を浴びました。`);
            }
            this.say(lines, { excited: false });
            return;
        }
        const opening = this.pickOne([
            ['打ったー！', '大きい！', '入ったー！ホームラン！'],
            ['打った！これは行ったか！', '行ったー！ホームラン！'],
            ['捉えた！', '高く上がって、伸びる伸びる！', 'スタンドイン！ホームラン！'],
            ['完璧な当たり！', '文句なし！ホームラン！']
        ]);
        const lines = just ? ['ジャストミート！', ...opening.slice(1)] : [...opening];
        if (name) lines[0] = `${name}、${lines[0]}`; // 「田中、打ったー！」
        if (walkOff && runs === 4) {
            lines.push('サヨナラ満塁ホームラン！', `${extra ? `延長${inning}回、` : ''}${name ? `${name}が` : ''}最高の形で試合を決めました！`);
        } else if (walkOff) {
            lines.push('サヨナラホームラン！', name ? `${name}が試合を決めました！` : '試合を決めました！');
        } else if (runs === 4) {
            lines.push('満塁ホームラン！グランドスラム！', 'ランナーが次々とホームイン、一挙4点！');
            if (swing === 'flip') lines.push('この一発で逆転です！');
            else if (swing === 'ahead') lines.push('勝ち越しの満塁弾！');
            else if (swing === 'tie') lines.push('満塁弾で同点に追いつきました！');
            else lines.push(this.pickOne(['試合の流れを大きく引き寄せました！', 'スタンドはお祭り騒ぎです！']));
        } else if (runs > 1) {
            lines.push(runs === 3 ? 'スリーランホームラン！' : 'ツーランホームラン！');
        }
        if (distance) lines.push(`飛距離、${distance}メートル！`);
        if (count) lines.push(`これで${count}本目！`);
        if (name && !walkOff) {
            if (hrToday >= 2) lines.push(`${name}、今日${hrToday}本目のホームラン！`, hrToday === 2 ? '今日は止まりません！' : '手がつけられません！');
            else if (batter.pinch) lines.push('代打で見事な一発！ベンチの起用に応えました！');
            else if (batter.slot === 4) lines.push('4番の一振り！主砲の仕事です！');
            else if (batter.ab >= 2 && batter.h === 0) lines.push('ここまでノーヒット、うっぷんを晴らす一発！');
            // シーズン戦：今シーズン何本目か（この試合の分も足す）
            if (batter.seasonHr !== null && batter.seasonHr !== undefined) {
                const n = batter.seasonHr + batter.hr + 1;
                if (n >= 2) lines.push(n % 10 === 0 ? `今シーズン${n}本目！ 大台に乗せました！` : `これで今シーズン${n}本目です！`);
            }
        }
        this.say(lines);
    }
};
