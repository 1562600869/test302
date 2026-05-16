class PuzzleGame {
    constructor() {
        this.canvas = document.getElementById('puzzleCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.pieces = [];
        this.difficulty = 4;
        this.pieceSize = 100;
        this.selectedPiece = null;
        this.image = null;
        this.imageUrl = '';
        this.puzzleId = null;
        this.elapsedTime = 0;
        this.timerInterval = null;
        this.isPlaying = false;
        this.isChallengeMode = false;
        this.challengeTimeLimit = 180;
        this.saveTimer = null;
        
        this.initEventListeners();
        this.loadLeaderboard();
    }

    initEventListeners() {
        document.getElementById('generateBtn').addEventListener('click', () => this.generatePuzzle());
        document.getElementById('loadBtn').addEventListener('click', () => this.loadSavedGame());
        document.getElementById('shuffleBtn').addEventListener('click', () => this.shuffle());
        document.getElementById('challengeBtn').addEventListener('click', () => this.startChallengeMode());
        document.getElementById('saveBtn').addEventListener('click', () => this.saveProgress());
        document.getElementById('resetBtn').addEventListener('click', () => this.resetGame());
        document.getElementById('shareBtn').addEventListener('click', () => this.shareResult());
        document.getElementById('playAgainBtn').addEventListener('click', () => this.playAgain());
        document.getElementById('copyBtn').addEventListener('click', () => this.copyShareLink());
        document.getElementById('retryBtn').addEventListener('click', () => this.retryChallenge());
        document.getElementById('backBtn').addEventListener('click', () => this.goHome());
        document.getElementById('refreshLeaderboard').addEventListener('click', () => this.loadLeaderboard());
        document.getElementById('leaderboardDifficulty').addEventListener('change', () => this.loadLeaderboard());
        
        this.canvas.addEventListener('click', (e) => this.handleCanvasClick(e));
    }

    async generatePuzzle(loadData = null) {
        const imageUrl = loadData ? loadData.imageUrl : document.getElementById('imageUrl').value;
        this.difficulty = loadData ? loadData.difficulty : parseInt(document.getElementById('difficulty').value);
        
        if (!imageUrl) {
            alert('请输入图片URL');
            return;
        }

        this.imageUrl = imageUrl;
        
        try {
            const response = await fetch('/api/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ imageUrl, difficulty: this.difficulty })
            });
            
            const data = await response.json();
            if (!data.success) {
                alert('生成拼图失败');
                return;
            }

            this.puzzleId = data.puzzleId;
            
            this.image = new Image();
            this.image.crossOrigin = 'anonymous';
            this.image.onload = () => {
                this.pieces = loadData ? loadData.pieces : data.pieces;
                this.pieceSize = 400 / this.difficulty;
                this.canvas.width = 400;
                this.canvas.height = 400;
                
                document.getElementById('previewImage').src = imageUrl;
                
                document.getElementById('setupSection').style.display = 'none';
                document.getElementById('gameSection').style.display = 'block';
                
                if (loadData) {
                    this.elapsedTime = loadData.elapsedTime;
                } else {
                    this.elapsedTime = 0;
                }
                this.startTimer();
                this.render();
            };
            this.image.src = imageUrl;
        } catch (error) {
            alert('加载图片失败，请检查URL');
        }
    }

    startTimer() {
        this.stopTimer();
        this.isPlaying = true;
        this.timerInterval = setInterval(() => {
            this.elapsedTime++;
            this.updateTimerDisplay();
            
            if (this.isChallengeMode && this.elapsedTime >= this.challengeTimeLimit) {
                this.gameOver();
            }
        }, 1000);
    }

    stopTimer() {
        this.isPlaying = false;
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    updateTimerDisplay() {
        const minutes = Math.floor(this.elapsedTime / 60);
        const seconds = this.elapsedTime % 60;
        document.getElementById('timer').textContent = 
            `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    shuffle() {
        const positions = this.pieces.map((_, i) => i);
        
        for (let i = positions.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [positions[i], positions[j]] = [positions[j], positions[i]];
        }
        
        const isSolvable = this.checkSolvability(positions, this.difficulty);
        if (!isSolvable) {
            if (this.difficulty % 2 === 1) {
                [positions[0], positions[1]] = [positions[1], positions[0]];
            } else {
                const lastRowStart = (this.difficulty - 1) * this.difficulty;
                [positions[lastRowStart], positions[lastRowStart + 1]] = 
                    [positions[lastRowStart + 1], positions[lastRowStart]];
            }
        }
        
        this.pieces.forEach((piece, index) => {
            piece.currentPos = positions[index];
        });
        
        this.debounceSave();
        this.render();
    }

    checkSolvability(positions, n) {
        let inversions = 0;
        for (let i = 0; i < positions.length - 1; i++) {
            for (let j = i + 1; j < positions.length; j++) {
                if (positions[i] > positions[j]) inversions++;
            }
        }
        
        if (n % 2 === 1) {
            return inversions % 2 === 0;
        } else {
            const emptyPos = positions.indexOf(n * n - 1);
            const emptyRowFromBottom = n - Math.floor(emptyPos / n);
            return (inversions + emptyRowFromBottom) % 2 === 0;
        }
    }

    startChallengeMode() {
        this.isChallengeMode = true;
        this.elapsedTime = 0;
        document.getElementById('modeBadge').style.display = 'block';
        this.shuffle();
        this.startTimer();
    }

    handleCanvasClick(e) {
        if (!this.isPlaying) return;
        
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        const x = (e.clientX - rect.left) * scaleX;
        const y = (e.clientY - rect.top) * scaleY;
        
        const col = Math.floor(x / this.pieceSize);
        const row = Math.floor(y / this.pieceSize);
        const pos = row * this.difficulty + col;
        
        const clickedPiece = this.pieces.find(p => p.currentPos === pos);
        
        if (clickedPiece && this.selectedPiece === null) {
            this.selectedPiece = clickedPiece;
        } else if (clickedPiece && this.selectedPiece !== null) {
            const tempPos = this.selectedPiece.currentPos;
            this.selectedPiece.currentPos = clickedPiece.currentPos;
            clickedPiece.currentPos = tempPos;
            this.selectedPiece = null;
            
            this.debounceSave();
            
            if (this.checkComplete()) {
                this.gameComplete();
            }
        } else {
            this.selectedPiece = null;
        }
        
        this.render();
    }

    debounceSave() {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
        }
        this.saveTimer = setTimeout(() => {
            this.saveProgress();
        }, 1000);
    }

    render() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.pieces.forEach(piece => {
            const col = piece.currentPos % this.difficulty;
            const row = Math.floor(piece.currentPos / this.difficulty);
            
            const srcX = piece.originalX * this.pieceSize;
            const srcY = piece.originalY * this.pieceSize;
            const destX = col * this.pieceSize;
            const destY = row * this.pieceSize;
            
            this.ctx.drawImage(
                this.image,
                srcX, srcY, this.pieceSize, this.pieceSize,
                destX, destY, this.pieceSize, this.pieceSize
            );
            
            this.ctx.strokeStyle = '#1e3a8a';
            this.ctx.lineWidth = 1;
            this.ctx.strokeRect(destX, destY, this.pieceSize, this.pieceSize);
            
            if (this.selectedPiece === piece) {
                this.ctx.strokeStyle = '#f59e0b';
                this.ctx.lineWidth = 3;
                this.ctx.strokeRect(destX + 2, destY + 2, this.pieceSize - 4, this.pieceSize - 4);
            }
        });
    }

    checkComplete() {
        return this.pieces.every(piece => piece.currentPos === piece.id);
    }

    async gameComplete() {
        this.stopTimer();
        
        const timeStr = document.getElementById('timer').textContent;
        document.getElementById('completeTime').textContent = timeStr;
        
        try {
            const response = await fetch('/api/leaderboard', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    time: this.elapsedTime,
                    difficulty: this.difficulty,
                    imageUrl: this.imageUrl
                })
            });
            
            const data = await response.json();
            if (data.success && data.rank <= 10) {
                document.getElementById('completeRank').style.display = 'block';
                document.getElementById('completeRank').querySelector('span').textContent = data.rank;
            }
        } catch (e) {
            console.error('Failed to submit score');
        }
        
        document.getElementById('completeModal').style.display = 'flex';
        this.loadLeaderboard();
    }

    gameOver() {
        this.stopTimer();
        document.getElementById('failModal').style.display = 'flex';
    }

    async saveProgress() {
        try {
            await fetch('/api/save', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    puzzleId: this.puzzleId,
                    pieces: this.pieces,
                    elapsedTime: this.elapsedTime,
                    difficulty: this.difficulty,
                    imageUrl: this.imageUrl
                })
            });
        } catch (e) {
            console.error('保存失败');
        }
    }

    async loadSavedGame() {
        try {
            const response = await fetch('/api/load');
            const data = await response.json();
            
            if (data.success) {
                this.generatePuzzle(data.data);
            } else {
                alert('没有找到保存的游戏记录');
            }
        } catch (e) {
            alert('加载失败');
        }
    }

    async shareResult() {
        try {
            const response = await fetch('/api/share', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    time: this.elapsedTime,
                    difficulty: this.difficulty,
                    imageUrl: this.imageUrl
                })
            });
            
            const data = await response.json();
            if (data.success) {
                const shareUrl = `${window.location.origin}/share/${data.shareId}`;
                document.getElementById('shareUrl').value = shareUrl;
                document.getElementById('shareLink').style.display = 'block';
            }
        } catch (e) {
            alert('生成分享链接失败');
        }
    }

    copyShareLink() {
        const input = document.getElementById('shareUrl');
        input.select();
        document.execCommand('copy');
        alert('链接已复制！');
    }

    playAgain() {
        document.getElementById('completeModal').style.display = 'none';
        this.resetGame();
    }

    retryChallenge() {
        document.getElementById('failModal').style.display = 'none';
        this.startChallengeMode();
    }

    goHome() {
        document.getElementById('failModal').style.display = 'none';
        this.resetGame();
        document.getElementById('gameSection').style.display = 'none';
        document.getElementById('setupSection').style.display = 'block';
    }

    resetGame() {
        this.stopTimer();
        this.elapsedTime = 0;
        this.isChallengeMode = false;
        this.selectedPiece = null;
        document.getElementById('timer').textContent = '00:00';
        document.getElementById('modeBadge').style.display = 'none';
        
        this.pieces.forEach(piece => piece.currentPos = piece.id);
        this.render();
    }

    async loadLeaderboard() {
        const difficulty = document.getElementById('leaderboardDifficulty').value;
        
        try {
            const response = await fetch(`/api/leaderboard?difficulty=${difficulty}`);
            const data = await response.json();
            
            const table = document.getElementById('leaderboardTable');
            
            if (!data.success || data.leaderboard.length === 0) {
                table.innerHTML = '<p class="empty-text">暂无记录</p>';
                return;
            }
            
            let html = '';
            data.leaderboard.forEach(entry => {
                const minutes = Math.floor(entry.time / 60);
                const seconds = entry.time % 60;
                const timeStr = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
                
                const rankClass = entry.rank <= 3 ? `rank-${entry.rank}` : 'rank-other';
                
                html += `
                    <div class="leaderboard-row">
                        <div class="rank-badge ${rankClass}">${entry.rank}</div>
                        <div class="time-cell">${timeStr}</div>
                    </div>
                `;
            });
            
            table.innerHTML = html;
        } catch (e) {
            console.error('Failed to load leaderboard');
        }
    }
}

const game = new PuzzleGame();
