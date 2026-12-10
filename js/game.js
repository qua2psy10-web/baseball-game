// メインゲームロジック - 選手が実際に動く本格的な野球ゲーム
const Game = {
    // 状態管理
    state: 'waiting', // waiting, windup, pitching, batting, fielding, running, result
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
    pitchSpeed: 0,
    pitchType: 'fastball',
    pitchTarget: { x: 0.5, y: 0.5 },

    // 打者データ
    currentBatter: null,
    swingQuality: 0,

    // 走者
    runners: {
        first: null,
        second: null,
        third: null
    },

    // ゲーム設定
    settings: {
        volume: 0.7,
        difficulty: 'normal',
        innings: 9
    },

    // 初期化
    init() {
        this.loadSettings();
        this.initEventListeners();
    },

    // 設定読み込み
    loadSettings() {
        const volume = document.getElementById('setting-volume');
        const difficulty = document.getElementById('setting-difficulty');
        const innings = document.getElementById('setting-innings');

        if (volume) {
            this.settings.volume = parseInt(volume.value) / 100;
            volume.addEventListener('input', (e) => {
                this.settings.volume = parseInt(e.target.value) / 100;
                AudioSystem.setVolume(this.settings.volume);
                this.saveSettings();
            });
        }

        if (difficulty) {
            this.settings.difficulty = difficulty.value;
            difficulty.addEventListener('change', (e) => {
                this.settings.difficulty = e.target.value;
                this.saveSettings();
            });
        }

        if (innings) {
            this.settings.innings = parseInt(innings.value);
            innings.addEventListener('change', (e) => {
                this.settings.innings = parseInt(e.target.value);
                this.saveSettings();
            });
        }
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
        const gameScreen = document.getElementById('screen-game');
        if (gameScreen) {
            gameScreen.addEventListener('touchstart', (e) => {
                if (this.state === 'pitching') {
                    this.handleSwing();
                }
                e.preventDefault();
            });

            gameScreen.addEventListener('click', (e) => {
                if (this.state === 'pitching') {
                    this.handleSwing();
                }
            });
        }

        const pitchButtons = document.querySelectorAll('.btn-pitch');
        pitchButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const type = btn.dataset.pitch;
                this.selectPitchType(type);
                e.stopPropagation();
            });
        });

        const btnSteal = document.getElementById('btn-steal');
        const btnBunt = document.getElementById('btn-bunt');

        if (btnSteal) {
            btnSteal.addEventListener('click', () => this.handleSteal());
        }

        if (btnBunt) {
            btnBunt.addEventListener('click', () => this.handleBunt());
        }
    },

    // ゲーム開始
    startGame(playerTeam, cpuTeam) {
        this.playerTeam = playerTeam;
        this.cpuTeam = cpuTeam;
        this.state = 'waiting';
        this.inning = 1;
        this.isTop = true;
        this.outs = 0;
        this.balls = 0;
        this.strikes = 0;
        this.score = { away: 0, home: 0 };
        this.hits = { away: 0, home: 0 };
        this.errors = { away: 0, home: 0 };
        this.runners = { first: null, second: null, third: null };

        GameEngine.init();
        GameEngine.initPlayers(playerTeam, cpuTeam);
        GameEngine.start();

        this.updateUI();
        this.startPitching();
    },

    // 投球開始
    startPitching() {
        this.state = 'windup';

        GameEngine.animations.pitcher.windup = true;
        GameEngine.animations.pitcher.frame = 0;

        setTimeout(() => this.throwPitch(), 800);
    },

    // 投球
    throwPitch() {
        this.state = 'pitching';

        const speed = 120 + Math.random() * 40;
        const target = this.pitchTarget;

        this.currentPitch = {
            speed: speed,
            type: this.pitchType,
            target: target
        };

        GameEngine.ball.x = 0.5;
        GameEngine.ball.y = 0.42;
        GameEngine.ball.z = 0;
        GameEngine.ball.visible = true;
        GameEngine.ball.trail = [];

        const dx = target.x - 0.5;
        const dy = target.y - 0.42;
        const dist = Math.sqrt(dx * dx + dy * dy);

        GameEngine.ball.vx = (dx / dist) * speed / 10;
        GameEngine.ball.vy = (dy / dist) * speed / 10;
        GameEngine.ball.vz = 0;

        AudioSystem.ball();
    },

    // スイング
    handleSwing() {
        if (this.state !== 'pitching') return;

        // 球の位置に基づくタイミング品質
        const ballProgress = 1 - (GameEngine.ball.y / 0.85);
        const timingWindow = 0.3;
        const timing = Math.abs(ballProgress - 0.7) / timingWindow;

        let quality = 0;
        if (timing < 0.3) {
            quality = 1.5;
        } else if (timing < 0.6) {
            quality = 1.2;
        } else if (timing < 1.0) {
            quality = 0.8;
        } else {
            quality = 0.3;
        }

        this.swingQuality = quality;

        GameEngine.animations.batter.swinging = true;
        GameEngine.animations.batter.frame = 0;

        this.simulateAtBat();
    },

    // 打席
    simulateAtBat() {
        const contact = this.swingQuality > 0.5;

        if (!contact) {
            this.strikes++;
            AudioSystem.strike();

            if (this.strikes >= 3) {
                this.recordOut();
                this.showResult('三振！');
            } else {
                this.showResult('空振り');
                setTimeout(() => this.startPitching(), 1500);
            }
        } else {
            const hitResult = this.simulateContact();
            this.processHitResult(hitResult);
        }
    },

    // コンタクト
    simulateContact() {
        const result = {
            type: 'normal',
            distance: 0,
            direction: 0,
            isHomeRun: false,
            isTriple: false,
            isDouble: false,
            isSingle: false,
            isFoul: false
        };

        const angles = [-30, -15, 0, 15, 30];
        result.direction = angles[Math.floor(Math.random() * angles.length)];

        const power = this.playerTeam.stats.batting.power;
        const basePower = 80 + (power - 70) * 0.5;
        const factor = this.swingQuality;

        result.distance = basePower * factor * (0.5 + Math.random() * 0.5);
        result.height = result.distance * 0.5 + Math.random() * 20;

        if (result.height < 15 && result.distance < 80) {
            const groundProb = 0.3 + (result.direction * result.direction) / 2000;
            if (Math.random() < groundProb) {
                result.type = 'ground';
                result.isFoul = false;
            }
        }

        if (result.distance < 70 && !result.isFoul) {
            const infieldProb = (result.distance - 50) / 30;
            const randomFactor = Math.random() * 0.3;
            if (infieldProb + randomFactor > 1) {
                result.isSingle = true;
                result.type = 'infield_single';
            }
        }

        if (result.distance > 100 && !result.isFoul) {
            const outProb = (result.distance - 100) / 150;
            if (Math.random() < outProb) {
                result.type = 'flyout';
            }
        }

        if (result.distance > 180 && result.height > 25) {
            const tripleProb = (result.distance - 180) / 100;
            if (Math.random() < tripleProb) {
                result.isTriple = true;
                result.isSingle = false;
                result.type = 'triple';
            }
        }

        if (result.distance > 120) {
            const doubleProb = (result.distance - 120) / 80;
            if (Math.random() < doubleProb) {
                result.isDouble = true;
                result.isSingle = false;
                result.type = 'double';
            }
        }

        if (result.distance > 200 && result.height > 30) {
            result.isHomeRun = true;
            result.isSingle = false;
            result.isDouble = false;
            result.isTriple = false;
            result.type = 'home_run';
        }

        if (result.isFoul || (this.swingQuality < 1.0 && Math.random() < 0.3)) {
            result.isFoul = true;
            result.type = 'foul';
        }

        return result;
    },

    // 打撃結果
    processHitResult(result) {
        this.state = 'fielding';

        // 野手を移動
        this.moveFieldersForBall(result);

        // 走者を移動
        this.advanceRunnersOnHit(result);

        if (result.isFoul) {
            this.strikes++;
            if (this.strikes >= 3) {
                this.recordOut();
            }
            this.showResult('ファウル');
        } else if (result.isHomeRun) {
            this.score.home += 1;
            this.showResult('ホームラン！');
            AudioSystem.homeRun();
        } else if (result.isTriple) {
            this.score.home += 1;
            this.showResult('三塁打！');
        } else if (result.isDouble) {
            this.score.home += 1;
            this.showResult('二塁打！');
        } else if (result.isSingle) {
            this.score.home += 1;
            this.showResult('単打！');
        } else {
            this.recordOut();
            this.showResult('アウト！');
        }

        this.updateUI();

        setTimeout(() => {
            if (this.outs >= 3) {
                this.endInning();
            } else {
                this.startPitching();
            }
        }, 2000);
    },

    // 野手を移動
    moveFieldersForBall(result) {
        if (result.type === 'ground') {
            const direction = result.direction;
            if (direction < -10) {
                GameEngine.moveFielderTo('3B', 0.25, 0.65);
                GameEngine.moveFielderTo('SS', 0.35, 0.55);
            } else if (direction > 10) {
                GameEngine.moveFielderTo('1B', 0.75, 0.65);
                GameEngine.moveFielderTo('2B', 0.65, 0.55);
            }
        } else {
            const angle = (result.direction / 90) * (Math.PI / 2);
            const distance = result.distance / 300;

            const targetX = 0.5 + Math.sin(angle) * distance * 0.4;
            const targetY = 0.3 + Math.cos(angle) * distance * 0.3;

            GameEngine.moveFielderTo('LF', Math.max(0.1, targetX - 0.15), targetY);
            GameEngine.moveFielderTo('CF', targetX, Math.max(0.15, targetY - 0.1));
            GameEngine.moveFielderTo('RF', Math.min(0.9, targetX + 0.15), targetY);
        }
    },

    // 走者を移動
    advanceRunnersOnHit(result) {
        if (result.isHomeRun) {
            // ホームラン: 全走者が見え
            if (this.runners.third) this.score.home += 1;
            if (this.runners.second) this.score.home += 1;
            if (this.runners.first) this.score.home += 1;
            this.runners = { first: null, second: null, third: null };
        } else if (result.isTriple) {
            // 三塁打: 走者はすべて得点、打者は三塁へ
            if (this.runners.third) this.score.home += 1;
            if (this.runners.second) this.score.home += 1;
            if (this.runners.first) this.score.home += 1;
            this.runners = { first: null, second: null, third: { player: this.playerTeam, name: 'Batter' } };
        } else if (result.isDouble) {
            // 二塁打: 三塁走者は得点、二塁走者は三塁へ、一塁走者は三塁へ
            const wasOnFirst = this.runners.first;
            const wasOnSecond = this.runners.second;
            const wasOnThird = this.runners.third;

            this.runners = { first: null, second: null, third: null };

            if (wasOnThird) this.score.home += 1;
            if (wasOnSecond) this.runners.third = { player: this.playerTeam, name: 'Runner' };
            if (wasOnFirst) this.runners.second = { player: this.playerTeam, name: 'Runner' };

            // 打者は二塁へ
            this.runners.second = { player: this.playerTeam, name: 'Batter' };
        } else if (result.isSingle) {
            // 単打: 三塁走者は得点、二塁走者は三塁へ、一塁走者は二塁へ
            const wasOnFirst = this.runners.first;
            const wasOnSecond = this.runners.second;
            const wasOnThird = this.runners.third;

            this.runners = { first: null, second: null, third: null };

            if (wasOnThird) this.score.home += 1;
            if (wasOnSecond) this.runners.third = { player: this.playerTeam, name: 'Runner' };
            if (wasOnFirst) this.runners.second = { player: this.playerTeam, name: 'Runner' };

            // 打者は一塁へ
            this.runners.first = { player: this.playerTeam, name: 'Batter' };
        }
    },

    // アウト
    recordOut() {
        this.outs++;
        if (this.outs >= 3) {
            this.endInning();
        }
    },

    // イニング終了
    endInning() {
        this.outs = 0;
        this.balls = 0;
        this.strikes = 0;

        if (this.isTop) {
            this.isTop = false;
            this.showResult('このイニングおわり');
        } else {
            this.isTop = true;
            this.inning++;
            if (this.inning > this.settings.innings) {
                this.endGame();
                return;
            }
            this.showResult('次のイニングへ');
        }

        setTimeout(() => {
            this.state = 'waiting';
        }, 1500);
    },

    // ゲーム終了
    endGame() {
        this.state = 'result';
        this.showScreen('screen-result');

        const resultTitle = document.getElementById('result-title');
        const resultScore = document.getElementById('result-score');
        const resultStats = document.getElementById('result-stats');

        if (resultTitle) {
            if (this.score.away > this.score.home) {
                resultTitle.textContent = 'ゲームセット';
            } else if (this.score.away < this.score.home) {
                resultTitle.textContent = '勝利！';
            } else {
                resultTitle.textContent = '引き分け';
            }
        }

        if (resultScore) {
            resultScore.textContent = `${this.score.away} - ${this.score.home}`;
        }

        if (resultStats) {
            resultStats.innerHTML = `
                <div class="stat-row">
                    <span>安打: ${this.hits.away + this.hits.home}</span>
                    <span>失点: ${this.score.away + this.score.home}</span>
                </div>
            `;
        }
    },

    // 投球
    selectPitchType(type) {
        this.pitchType = type;
        this.showResult(`${this.getPitchName(type)} 投球`);
    },

    // 球種名
    getPitchName(type) {
        const names = {
            'fastball': '直球',
            'curve': 'カーブ',
            'slider': 'スライダー',
            'changeup': 'チェンジアップ',
            'sinker': 'シンカー',
            'forkball': 'フォーク'
        };
        return names[type] || '直球';
    },

    // ステール
    handleSteal() {
        const baseNames = ['first', 'second', 'third'];
        const currentBase = baseNames.find(base => this.runners[base]);

        if (!currentBase) {
            this.showResult('走者はいません');
            return;
        }

        const success = Math.random() > 0.5;

        if (success) {
            // 走者を次の塁へ移動
            const nextBase = currentBase === 'first' ? 'second' : 
                             currentBase === 'second' ? 'third' : null;

            if (nextBase) {
                this.runners[nextBase] = this.runners[currentBase];
                this.runners[currentBase] = null;
                this.showResult('ステール成功！');
            }
        } else {
            this.recordOut();
            this.showResult('ステール失敗');
        }

        this.updateUI();
    },

    // バント
    handleBunt() {
        if (this.state !== 'pitching') return;

        const result = {
            type: 'bunt',
            distance: 30 + Math.random() * 20,
            isFoul: Math.random() < 0.3
        };

        if (result.isFoul) {
            this.strikes++;
            if (this.strikes >= 3) {
                this.recordOut();
            }
            this.showResult('バントファウル');
        } else {
            // バント成功 - 走者を進める
            const wasOnFirst = this.runners.first;
            const wasOnSecond = this.runners.second;
            const wasOnThird = this.runners.third;

            this.runners = { first: null, second: null, third: null };

            if (wasOnThird) this.score.home += 1;
            if (wasOnSecond) this.runners.third = { player: this.playerTeam, name: 'Runner' };
            if (wasOnFirst) this.runners.second = { player: this.playerTeam, name: 'Runner' };

            this.runners.first = { player: this.playerTeam, name: 'Batter' };

            this.showResult('バント成功！');
        }

        this.updateUI();
    },

    // UI更新
    updateUI() {
        const inningInfo = document.getElementById('inning-display');
        const countInfo = document.getElementById('count-display');
        const outsInfo = document.getElementById('outs-display');

        if (inningInfo) {
            inningInfo.textContent = `${this.inning}回${this.isTop ? '表' : '裏'}`;
        }

        if (countInfo) {
            countInfo.textContent = `${this.balls}-${this.strikes}`;
        }

        if (outsInfo) {
            outsInfo.textContent = `${this.outs} OUT`;
        }

        this.updateScoreboard();
        this.updateBasesVisual();
    },

    // スコアボード更新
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

    // 塁表示更新
    updateBasesVisual() {
        const basesDisplay = document.getElementById('bases-display');
        if (!basesDisplay) return;

        const baseElements = ['first', 'second', 'third'];
        baseElements.forEach(base => {
            const element = document.getElementById(`base-${base}`);
            if (element) {
                if (this.runners[base]) {
                    element.classList.add('occupied');
                } else {
                    element.classList.remove('occupied');
                }
            }
        });
    },

    // 結果表示
    showResult(message) {
        const messageOverlay = document.getElementById('message-overlay');
        const messageText = document.getElementById('message-text');

        if (messageOverlay && messageText) {
            messageText.textContent = message;
            messageOverlay.classList.remove('hidden');

            setTimeout(() => {
                messageOverlay.classList.add('hidden');
            }, 2000);
        }
    },

    // 画面切り替え
    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(screenId).classList.add('active');
    }
};
