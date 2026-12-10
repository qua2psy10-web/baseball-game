// メインゲームロジック
const Game = {
    // 状態管理
    state: 'waiting', // waiting, pitching, batting, running, fielding, result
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

    // 塁上
    bases: {
        first: null,
        second: null,
        third: null
    },

    // 投球データ
    currentPitch: null,
    pitchSpeed: 0,
    pitchType: 'fastball',
    pitchTarget: { x: 0.5, y: 0.5 },

    // 打者データ
    currentBatter: null,
    batterTiming: 0,
    swingQuality: 0,

    // 走者
    runners: {
        first: null,
        second: null,
        third: null
    },

    // タイミングバー
    timingPosition: 0,
    timingDirection: 1,
    timingSpeed: 2,

    // 投球コース選択
    selectedZone: null,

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
        // 打撃コントロール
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

        // 投球コントロール
        const pitchButtons = document.querySelectorAll('.btn-pitch');
        pitchButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const type = btn.dataset.pitch;
                this.selectPitchType(type);
                e.stopPropagation();
            });
        });

        // 走塁コントロール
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
        this.bases = { first: null, second: null, third: null };
        this.runners = { first: null, second: null, third: null };

        this.updateUI();
        this.startPitching();
    },

    // 投球開始
    startPitching() {
        this.state = 'pitching';
        this.timingPosition = 0;
        this.timingDirection = 1;
        this.showControlPanel('batting');

        // タイミングバー開始
        this.startTimingBar();
    },

    // タイミングバー開始
    startTimingBar() {
        const updateTiming = () => {
            if (this.state !== 'pitching') return;

            this.timingPosition += this.timingDirection * this.timingSpeed;

            if (this.timingPosition >= 100) {
                this.timingPosition = 100;
                this.timingDirection = -1;
            } else if (this.timingPosition <= 0) {
                this.timingPosition = 0;
                this.timingDirection = 1;
            }

            this.updateTimingBar();
            requestAnimationFrame(updateTiming);
        };

        updateTiming();
    },

    // タイミングバー更新
    updateTimingBar() {
        const indicator = document.getElementById('timing-indicator');
        if (indicator) {
            indicator.style.left = this.timingPosition + '%';
        }
    },

    // スイング
    handleSwing() {
        if (this.state !== 'pitching') return;

        // タイミング品質を計算
        const targetZone = 50; // 中心
        const tolerance = 15;
        const diff = Math.abs(this.timingPosition - targetZone);

        let quality = 0;
        if (diff <= tolerance / 2) {
            quality = 1.5; // ピタtiming
        } else if (diff <= tolerance) {
            quality = 1.2; //良好的
        } else if (diff <= tolerance * 1.5) {
            quality = 0.8; // 平凡
        } else {
            quality = 0.3; // 不良
        }

        this.swingQuality = quality;
        this.simulateAtBat();
    },

    // 打席開始
    simulateAtBat() {
        const contact = this.swingQuality > 0.5;

        if (!contact) {
            // 空振り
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
            // 打撃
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

        // 方向（ランダム）
        const angles = [-30, -15, 0, 15, 30];
        result.direction = angles[Math.floor(Math.random() * angles.length)];

        // 飛距離
        const power = this.playerTeam.stats.batting.power;
        const basePower = 80 + (power - 70) * 0.5;
        const factor = this.swingQuality;

        result.distance = basePower * factor * (0.5 + Math.random() * 0.5);

        // 高さは角度に依存
        result.height = result.distance * 0.5 + Math.random() * 20;

        // 内野ゴロ？
        if (result.height < 15 && result.distance < 80) {
            const groundProb = 0.3 + (result.direction * result.direction) / 2000;
            if (Math.random() < groundProb) {
                result.type = 'ground';
                result.isFoul = false;
            }
        }

        // 内野安打？
        if (result.distance < 70 && !result.isFoul) {
            const infieldProb = (result.distance - 50) / 30;
            const randomFactor = Math.random() * 0.3;
            if (infieldProb + randomFactor > 1) {
                result.isSingle = true;
                result.type = 'infield_single';
            }
        }

        // 外野飛球？
        if (result.distance > 100 && !result.isFoul) {
            const outProb = (result.distance - 100) / 150;
            if (Math.random() < outProb) {
                result.type = 'flyout';
            }
        }

        // 三塁打？
        if (result.distance > 180 && result.height > 25) {
            const tripleProb = (result.distance - 180) / 100;
            if (Math.random() < tripleProb) {
                result.isTriple = true;
                result.isSingle = false;
                result.type = 'triple';
            }
        }

        // 二塁打？
        if (result.distance > 120) {
            const doubleProb = (result.distance - 120) / 80;
            if (Math.random() < doubleProb) {
                result.isDouble = true;
                result.isSingle = false;
                result.type = 'double';
            }
        }

        // ホームラン？
        if (result.distance > 200 && result.height > 30) {
            result.isHomeRun = true;
            result.isSingle = false;
            result.isDouble = false;
            result.isTriple = false;
            result.type = 'home_run';
        }

        // ファウル
        if (result.isFoul || (this.swingQuality < 1.0 && Math.random() < 0.3)) {
            result.isFoul = true;
            result.type = 'foul';
        }

        return result;
    },

    // 打撃結果
    processHitResult(result) {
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
        if (this.state !== 'running') return;

        const baseNames = ['first', 'second', 'third'];
        const currentBase = baseNames.find(base => this.runners[base]);

        if (!currentBase) return;

        const success = Math.random() > 0.5; // 50% success

        if (success) {
            this.advanceRunner(currentBase);
            this.showResult('ステール成功！');
        } else {
            this.recordOut();
            this.showResult('ステール失敗');
        }

        this.updateUI();
    },

    // バント
    handleBunt() {
        if (this.state !== 'running') return;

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
            this.showResult('バント成功！');
        }

        this.updateUI();
    },

    // 走者進
    advanceRunner(base) {
        if (base === 'first' && this.runners.first) {
            this.runners.first = null;
            this.runners.second = this.runners.second || null;
        } else if (base === 'second' && this.runners.second) {
            this.runners.second = null;
        this.runners.third = this.runners.third || null;
        } else if (base === 'third' && this.runners.third) {
            this.runners.third = null;
            this.score.home += 1;
        }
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

        if (this.runners.first) {
            document.getElementById('base-first')?.classList.add('occupied');
        }
        if (this.runners.second) {
            document.getElementById('base-second')?.classList.add('occupied');
        }
        if (this.runners.third) {
            document.getElementById('base-third')?.classList.add('occupied');
        }
    },

    // コントロールパネル表示
    showControlPanel(panelName) {
        const panels = ['batting', 'pitching', 'running'];
        panels.forEach(p => {
            const panel = document.getElementById(p + '-controls');
            if (panel) {
                if (p === panelName) {
                    panel.classList.remove('hidden');
                } else {
                    panel.classList.add('hidden');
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