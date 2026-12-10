// メイン画面管理とゲーム初期化
const ScreenManager = {
    currentScreen: 'title',
    selectedTeam: null,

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

        // 投球タイプボタン
        document.querySelectorAll('.pitch-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const type = btn.dataset.pitch;
                Game.selectPitchType(type);
                e.stopPropagation();
            });
        });

        // 走塁ボタン
        const btnSteal = document.getElementById('btn-steal');
        const btnBunt = document.getElementById('btn-bunt');

        if (btnSteal) {
            btnSteal.addEventListener('click', () => Game.handleSteal());
        }

        if (btnBunt) {
            btnBunt.addEventListener('click', () => Game.handleBunt());
        }
    },

    // アクション処理
    handleAction(action) {
        switch(action) {
            case 'season':
            case 'practice':
            case 'homerun':
                this.showTeamSelect();
                break;
            case 'settings':
                this.showScreen('screen-settings');
                break;
            case 'back':
                this.showScreen('screen-title');
                break;
            case 'title':
                this.showScreen('screen-title');
                break;
            case 'retry':
                this.showScreen('screen-title');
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
        this.showScreen('screen-team-select');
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

        // CPUチームをランダムに選択
        const otherTeams = TEAMS.filter(t => t.id !== this.selectedTeam.id);
        const cpuTeam = otherTeams[Math.floor(Math.random() * otherTeams.length)];

        // ゲーム開始
        Game.startGame(this.selectedTeam, cpuTeam);
        this.showScreen('screen-game');
    }
};

// ゲームエンジン初期化
function initGame() {
    // サウンドシステム初期化
    AudioSystem.init();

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