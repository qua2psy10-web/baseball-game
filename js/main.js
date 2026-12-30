// メイン画面管理とゲーム初期化
const ScreenManager = {
    currentScreen: 'title',
    selectedTeam: null,
    mode: 'season',

    // 初期化
    init() {
        this.initEventListeners();
        this.initTeamGrid();
    },

    // イベントリスナー
    initEventListeners() {
        // タイトル画面のボタン
        document.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = btn.dataset.action;
                this.handleAction(action);
            });
        });

        // チーム選択
        const confirmBtn = document.getElementById('btn-confirm-team');
        if (confirmBtn) {
            confirmBtn.addEventListener('click', () => this.confirmTeam());
        }

        // 投球タイプ・走塁ボタンは game.js 側で登録済み（ここで登録すると2回実行される）

        // iPhone などでは最初のタップまで音が出ないため、最初の操作で音声を有効化
        document.addEventListener('pointerdown', () => { AudioSystem.unlock(); Commentary.unlock(); }, { once: true });
    },

    // アクション処理
    handleAction(action) {
        switch(action) {
            case 'season':
            case 'practice':
            case 'homerun':
                this.mode = action;
                this.leagueSetup = false;
                Game.leagueMode = false;
                this.showTeamSelect();
                break;
            case 'league':
                // 続きのシーズンがあれば順位表へ、なければチームを選んで始める
                this.mode = 'season';
                if (League.load()) {
                    this.showLeague();
                } else {
                    this.leagueSetup = true;
                    this.showTeamSelect();
                }
                break;
            case 'league-show':
                Game.stopGame();
                this.showLeague();
                break;
            case 'league-next': {
                const opp = League.nextOpponent();
                if (!opp) break;
                this.mode = 'season';
                this.selectedTeam = League.team(League.data.teamId);
                Game.leagueMode = true;
                this.showScreen('screen-game');
                Game.startGame(this.selectedTeam, opp, 'season');
                break;
            }
            case 'lineup-edit':
                if (!League.active) break;
                League.openLineup();
                this.showScreen('screen-lineup');
                break;
            case 'lineup-reset':
                League.resetLineup();
                break;
            case 'lineup-save':
                League.saveLineup();
                this.showLeague();
                break;
            case 'lineup-cancel':
                this.showLeague();
                break;
            case 'history':
                // 戻る先（タイトルか順位表）を覚えておく
                this.historyFrom = this.currentScreen;
                document.getElementById('history-body').innerHTML = League.historyHtml();
                this.showScreen('screen-history');
                break;
            case 'history-back':
                if (this.historyFrom === 'screen-league' && League.active) this.showLeague();
                else this.showScreen('screen-title');
                break;
            case 'league-new':
                if (League.active && !League.finished && !window.confirm('いまのシーズンは途中なので、記録に残りません。新しいシーズンを始めますか？')) break;
                League.reset();
                this.leagueSetup = true;
                this.showTeamSelect();
                break;
            case 'settings':
                this.showScreen('screen-settings');
                break;
            case 'ranking':
                Game.showRankingScreen();
                this.showScreen('screen-ranking');
                break;
            case 'back':
                this.leagueSetup = false;
                this.showScreen('screen-title');
                break;
            case 'title':
                Game.stopGame();
                this.showScreen('screen-title');
                break;
            case 'retry':
                // 同じ組み合わせでもう一度
                if (this.selectedTeam && Game.cpuTeam) {
                    this.showScreen('screen-game');
                    Game.startGame(this.selectedTeam, Game.cpuTeam, this.mode);
                } else {
                    this.showScreen('screen-title');
                }
                break;
        }
    },

    // 画面表示
    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        document.getElementById(screenId).classList.add('active');
        this.currentScreen = screenId;
    },

    // チーム選択画面
    showTeamSelect() {
        const title = document.getElementById('team-select-title');
        if (title) title.textContent = this.leagueSetup ? 'シーズン戦のチームを選択' : 'チームを選択';
        // シーズン戦を始めるときは、試合数も選ぶ（最初は10試合）
        const length = document.getElementById('league-length');
        if (length) {
            length.classList.toggle('hidden', !this.leagueSetup);
            if (!length.dataset.ready) {
                length.dataset.ready = '1';
                length.querySelectorAll('.length-btn').forEach(btn => {
                    btn.addEventListener('click', () => {
                        this.leagueRounds = Number(btn.dataset.rounds);
                        length.querySelectorAll('.length-btn').forEach(b => b.classList.toggle('selected', b === btn));
                    });
                });
            }
            this.leagueRounds = League.ROUNDS;
            length.querySelectorAll('.length-btn').forEach(b => b.classList.toggle('selected', Number(b.dataset.rounds) === League.ROUNDS));
        }
        this.showScreen('screen-team-select');
    },

    // シーズン戦の順位表
    showLeague() {
        League.render();
        this.showScreen('screen-league');
    },

    // チームグリッド初期化
    initTeamGrid() {
        const teamGrid = document.getElementById('team-grid');
        if (!teamGrid) return;

        teamGrid.innerHTML = '';

        TEAMS.forEach(team => {
            const card = document.createElement('div');
            card.className = 'team-card';
            card.dataset.teamId = team.id;

            card.innerHTML = `
                <div class="team-logo" style="background: ${team.color}">
                    ${team.logo}
                </div>
                <div class="team-name-display">${team.nickname}</div>
            `;

            card.addEventListener('click', () => this.selectTeam(team.id));
            teamGrid.appendChild(card);
        });
    },

    // チーム選択
    selectTeam(teamId) {
        // 前の選択を解除
        document.querySelectorAll('.team-card').forEach(c => c.classList.remove('selected'));

        // 新しい選択
        const card = document.querySelector(`[data-team-id="${teamId}"]`);
        if (card) {
            card.classList.add('selected');
            this.selectedTeam = TEAMS.find(t => t.id === teamId);
        }

        // 決定ボタンを有効化
        const confirmBtn = document.getElementById('btn-confirm-team');
        if (confirmBtn) {
            confirmBtn.disabled = false;
        }
    },

    // チーム決定
    confirmTeam() {
        if (!this.selectedTeam) return;

        // シーズン戦：日程を作って順位表へ
        if (this.leagueSetup) {
            this.leagueSetup = false;
            League.start(this.selectedTeam, this.leagueRounds || League.ROUNDS);
            this.showLeague();
            return;
        }

        // CPUチームをランダムに選択
        const otherTeams = TEAMS.filter(t => t.id !== this.selectedTeam.id);
        const cpuTeam = otherTeams[Math.floor(Math.random() * otherTeams.length)];

        // 先に試合画面を表示してから開始する（非表示のままだとキャンバスの大きさが0になる）
        this.showScreen('screen-game');
        Game.startGame(this.selectedTeam, cpuTeam, this.mode);
    }
};

// ゲーム初期化
function initGame() {
    // サウンドシステム初期化
    AudioSystem.init();
    Commentary.init();

    // ゲーム初期化
    Game.init();

    // 画面管理初期化
    ScreenManager.init();

    console.log('Baseball Game Initialized');
}

// DOM読み込み完了時
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGame);
} else {
    initGame();
}
