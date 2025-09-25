    // --- Constants & DOM ---
    const canvas = document.getElementById('tetris');
    const context = canvas.getContext('2d');
    context.scale(20, 20);

    const previewCanvas = document.getElementById('preview');
    const previewCtx = previewCanvas.getContext('2d');
    previewCtx.scale(20, 20);

    const holdCanvas = document.getElementById('hold');
    const holdCtx = holdCanvas.getContext('2d');
    holdCtx.scale(20, 20);

    const gameOverElem = document.getElementById('gameOver');
    const pauseBtn = document.getElementById('pauseBtn');
    const restartBtn = document.getElementById('restartBtn');

    const ROWS = 20;
    const COLS = 12;
    const pieceNames = 'TJLOSZI';

    // --- Game Variables ---
    let paused = false;
    let canHold = true;
    let heldPiece = null;
    let dropCounter = 0;
    let dropInterval = 700;
    let lastTime = 0;
    let gameOver = false;
    let combo = 0;
    let linesLastMove = 0;
    let bag = [];
    let nextPiece = null;
    let queue = [];
    let lastMoveWasRotation = false;
    let lockDelay = 0;
    let lockDelayLimit = 500;

    // --- Arena & Player ---
    const arena = createMatrix(COLS, ROWS);

    const player = {
      pos: {x:0, y:0},
      matrix: null,
      score: 0,
      level: 1,
      lines: 0,
    };

    // --- Piece Appearance ---
    const cellStrokeColor = "#222";
    const logoSrc = "logo.png"; // Make sure logo.png is in the same folder!

    const logoImg = new Image();
    logoImg.src = logoSrc;
    let logoLoaded = false;
    logoImg.onload = () => {
      logoLoaded = true;
      draw();
      drawPreview();
      drawHold();
    };

    // --- Helper Functions ---
    function createMatrix(w, h) {
      const matrix = [];
      while (h--) matrix.push(new Array(w).fill(0));
      return matrix;
    }

    function createPiece(type) {
      switch(type) {
        case 'T': return [[0,0,0],[1,1,1],[0,1,0]];
        case 'O': return [[2,2],[2,2]];
        case 'L': return [[0,3,0],[0,3,0],[0,3,3]];
        case 'J': return [[0,4,0],[0,4,0],[4,4,0]];
        case 'I': return [[0,0,0,0],[5,5,5,5],[0,0,0,0],[0,0,0,0]];
        case 'S': return [[0,6,6],[6,6,0],[0,0,0]];
        case 'Z': return [[7,7,0],[0,7,7],[0,0,0]];
      }
    }

    // --- Bag System & Piece Queue ---
    function refillBag() {
      bag = pieceNames.split('').sort(() => Math.random() - 0.5);
    }

    function getNextFromBag() {
      if (bag.length === 0) refillBag();
      return createPiece(bag.pop());
    }

    function getNextPiece() {
      if (queue.length < 3) {
        while (queue.length < 3) queue.push(getNextFromBag());
      }
      return queue.shift();
    }

    function resetPlayer() {
      player.matrix = nextPiece;
      nextPiece = getNextPiece();
      player.pos.y = 0;
      player.pos.x = Math.floor(COLS / 2) - Math.floor(player.matrix[0].length / 2);
      drawPreview();
      drawQueue();
      drawHold();
      lastMoveWasRotation = false;
      lockDelay = 0;
    }

    // --- IMAGE DRAWING ---
    function drawMatrix(matrix, offset, ctx = context, ghost = false) {
      for (let y = 0; y < matrix.length; ++y) {
        for (let x = 0; x < matrix[y].length; ++x) {
          if (matrix[y][x] !== 0) {
            ctx.globalAlpha = ghost ? 0.3 : 1.0;
            if (logoLoaded) {
              // Draw logo.png inside cell
              ctx.drawImage(
                logoImg,
                x + offset.x, y + offset.y, 1, 1
              );
            } else {
              // fallback to gray until logo loads
              ctx.fillStyle = "#888";
              ctx.fillRect(x + offset.x, y + offset.y, 1, 1);
            }
            // Cell outline (for visibility)
            ctx.strokeStyle = cellStrokeColor;
            ctx.lineWidth = 0.07;
            ctx.strokeRect(x + offset.x, y + offset.y, 1, 1);
            ctx.globalAlpha = 1.0;
          }
        }
      }
    }

    function drawGhost() {
      const ghost = {
        pos: {...player.pos},
        matrix: player.matrix
      };
      while (!collide(arena, ghost)) {
        ghost.pos.y++;
      }
      ghost.pos.y--;
      drawMatrix(ghost.matrix, ghost.pos, context, true);
    }

    function draw() {
      context.fillStyle = '#111';
      context.fillRect(0, 0, canvas.width, canvas.height);
      drawMatrix(arena, {x:0, y:0});
      drawGhost();
      drawMatrix(player.matrix, player.pos);
    }

    function drawPreview() {
      previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
      previewCtx.fillStyle = "#111";
      previewCtx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
      drawMatrix(nextPiece, {x:1, y:1}, previewCtx);
    }

    function drawHold() {
      holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
      holdCtx.fillStyle = "#111";
      holdCtx.fillRect(0, 0, holdCanvas.width, holdCanvas.height);
      if (heldPiece)
        drawMatrix(heldPiece, {x:1, y:1}, holdCtx);
    }

    function drawQueue() {
      // You could add a canvas for next-next piece & render here for more sophistication.
    }

    function collide(arena, player) {
      const m = player.matrix;
      const o = player.pos;
      for (let y = 0; y < m.length; ++y) {
        for (let x = 0; x < m[y].length; ++x) {
          if (m[y][x] !== 0 &&
              (arena[y + o.y] && arena[y + o.y][x + o.x]) !== 0) {
            return true;
          }
        }
      }
      return false;
    }

    function merge(arena, player) {
      player.matrix.forEach((row, y) => {
        row.forEach((value, x) => {
          if (value !== 0) {
            arena[y + player.pos.y][x + player.pos.x] = value;
          }
        });
      });
    }

    function rotate(matrix, dir) {
      for (let y = 0; y < matrix.length; ++y) {
        for (let x = 0; x < y; ++x) {
          [matrix[x][y], matrix[y][x]] = [matrix[y][x], matrix[x][y]];
        }
      }
      if (dir > 0) matrix.forEach(row => row.reverse());
      else matrix.reverse();
    }

    function playerMove(dir) {
      player.pos.x += dir;
      if (collide(arena, player)) player.pos.x -= dir;
    }

    function playerRotate(dir) {
      const pos = player.pos.x;
      let offset = 1;
      rotate(player.matrix, dir);
      lastMoveWasRotation = true;
      while (collide(arena, player)) {
        player.pos.x += offset;
        offset = -(offset + (offset > 0 ? 1 : -1));
        if (offset > player.matrix[0].length) {
          rotate(player.matrix, -dir);
          player.pos.x = pos;
          return;
        }
      }
    }

    function playerDrop() {
      player.pos.y++;
      if (collide(arena, player)) {
        player.pos.y--;
        merge(arena, player);
        afterPieceLocked();
      }
      dropCounter = 0;
    }

    function hardDrop() {
      let dropDist = 0;
      while (!collide(arena, player)) {
        player.pos.y++;
        dropDist++;
      }
      player.pos.y--;
      merge(arena, player);
      afterPieceLocked();
    }

    function afterPieceLocked() {
      arenaSweep();
      resetPlayer();
      canHold = true;
      if (collide(arena, player)) {
        endGame();
      }
    }

    function holdPiece() {
      if (!canHold) return;
      if (heldPiece === null) {
        heldPiece = player.matrix;
        resetPlayer();
      } else {
        [heldPiece, player.matrix] = [player.matrix, heldPiece];
        player.pos.y = 0;
        player.pos.x = Math.floor(COLS / 2) - Math.floor(player.matrix[0].length / 2);
      }
      canHold = false;
      drawHold();
    }

    function arenaSweep() {
      outer: for (let y = arena.length - 1; y >= 0; --y) {
        for (let x = 0; x < arena[y].length; ++x) {
          if (arena[y][x] === 0) continue outer;
        }
        const row = arena.splice(y, 1)[0].fill(0);
        arena.unshift(row);
        ++y;
      }
    }

    function endGame() {
      gameOver = true;
      gameOverElem.style.display = 'block';
      pauseBtn.innerText = 'Pause';
    }

    function pauseGame() {
      if (gameOver) return;
      paused = !paused;
      pauseBtn.innerText = paused ? 'Resume' : 'Pause';
      if (!paused) {
        lastTime = performance.now();
        update(lastTime);
      }
    }

    function restartGame() {
      arena.forEach(row => row.fill(0));
      heldPiece = null;
      canHold = true;
      dropInterval = 700;
      bag = [];
      queue = [];
      nextPiece = getNextPiece();
      gameOver = false;
      paused = false;
      gameOverElem.style.display = 'none';
      pauseBtn.innerText = 'Pause';
      resetPlayer();
      drawHold();
      update();
    }

    // --- Input ---
    document.addEventListener('keydown', event => {
      // Prevent unwanted scrolling with arrow keys
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();

      if (gameOver && (event.key === 'Enter' || event.key === 'N')) {
        restartGame();
      }
      if (!gameOver && !paused) {
        if (event.key === 'ArrowLeft') {
          playerMove(-1);
        } else if (event.key === 'ArrowRight') {
          playerMove(1);
        } else if (event.key === 'ArrowDown') {
          playerDrop();
        } else if (event.key === ' ') {
          hardDrop();
        } else if (event.key === 'q' || event.key === 'Q' || event.key === 'ArrowUp') {
          playerRotate(-1);
        } else if (event.key === 'w' || event.key === 'W') {
          playerRotate(1);
        } else if (event.key === 'Shift' || event.key === 'c' || event.key === 'C') {
          holdPiece();
        } else if (event.key === 'p' || event.key === 'P') {
          pauseGame();
        }
      }
    });

    pauseBtn.onclick = pauseGame;
    restartBtn.onclick = restartGame;

    // --- Game Loop ---
    function update(time = 0) {
      if (gameOver || paused) return;
      const deltaTime = time - lastTime;
      lastTime = time;
      dropCounter += deltaTime;

      if (dropCounter > dropInterval) {
        playerDrop();
        dropCounter = 0;
      }
      draw();
      requestAnimationFrame(update);
    }

    // --- Start Game ---
    nextPiece = getNextPiece();
    resetPlayer();
    drawHold();
    update();

    // --- Touch Controls (mobile support) ---
    let touchStartX = null;
    let touchStartY = null;
    canvas.addEventListener('touchstart', function(e) {
      if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    });
    canvas.addEventListener('touchend', function(e) {
      if (!touchStartX || !touchStartY) return;
      let dx = e.changedTouches[0].clientX - touchStartX;
      let dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 20) playerMove(1);
        else if (dx < -20) playerMove(-1);
      } else {
        if (dy > 20) playerDrop();
        else if (dy < -20) playerRotate(1); // swipe up to rotate
      }
      touchStartX = null; touchStartY = null;
    });

    // --- Tooltip for Controls (optional improvement) ---
    pauseBtn.title = "Pause/Resume (P)";
    restartBtn.title = "Restart (Enter/N)";