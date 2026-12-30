const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

const paddle = { width: 96, height: 12, x: (WIDTH - 96) / 2, speed: 6 };
const ball = { x: WIDTH / 2, y: HEIGHT - 120, radius: 8, vx: 3.2, vy: -3.8 };
const keys = new Set();
const bricks = [];

let score = 0;
let state = 'playing';

const brickColors = ['#e8c468', '#e88b5a', '#7fb7a4'];

function buildBricks() {
  bricks.length = 0;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      bricks.push({
        x: 56 + col * 76,
        y: 52 + row * 28,
        width: 64,
        height: 18,
        color: brickColors[row % brickColors.length],
        alive: true,
      });
    }
  }
}

function reset() {
  paddle.x = (WIDTH - paddle.width) / 2;
  ball.x = WIDTH / 2;
  ball.y = HEIGHT - 120;
  ball.vx = Math.random() < 0.5 ? -3.2 : 3.2;
  ball.vy = -3.8;
  score = 0;
  state = 'playing';
  buildBricks();
}

window.addEventListener('keydown', (event) => {
  if (['ArrowLeft', 'ArrowRight', ' ', 'Enter'].includes(event.key)) {
    event.preventDefault();
  }
  keys.add(event.key);
  if (state === 'over' && (event.key === 'Enter' || event.key === ' ')) {
    reset();
  }
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.key);
});

function update() {
  if (state === 'over') return;

  if (keys.has('ArrowLeft')) paddle.x -= paddle.speed;
  if (keys.has('ArrowRight')) paddle.x += paddle.speed;
  paddle.x = Math.max(0, Math.min(WIDTH - paddle.width, paddle.x));

  ball.x += ball.vx;
  ball.y += ball.vy;

  if (ball.x - ball.radius < 0 || ball.x + ball.radius > WIDTH) {
    ball.vx *= -1;
  }
  if (ball.y - ball.radius < 0) {
    ball.vy *= -1;
  }

  const paddleTop = HEIGHT - 40;
  if (
    ball.vy > 0 &&
    ball.y + ball.radius >= paddleTop &&
    ball.y + ball.radius <= paddleTop + paddle.height + 8 &&
    ball.x >= paddle.x &&
    ball.x <= paddle.x + paddle.width
  ) {
    ball.vy = -Math.abs(ball.vy);
    const offset = (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2);
    ball.vx = Math.max(-5.6, Math.min(5.6, ball.vx + offset * 1.2));
  }

  if (ball.y - ball.radius > HEIGHT) {
    state = 'over';
  }

  let alive = 0;
  for (const brick of bricks) {
    if (!brick.alive) continue;
    alive += 1;
    const hit =
      ball.x + ball.radius > brick.x &&
      ball.x - ball.radius < brick.x + brick.width &&
      ball.y + ball.radius > brick.y &&
      ball.y - ball.radius < brick.y + brick.height;
    if (hit) {
      brick.alive = false;
      ball.vy *= -1;
      score += 10;
      alive -= 1;
    }
  }

  if (alive === 0) {
    reset();
  }
}

function draw() {
  ctx.fillStyle = '#1b1b24';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const brick of bricks) {
    if (!brick.alive) continue;
    ctx.fillStyle = brick.color;
    ctx.fillRect(brick.x, brick.y, brick.width, brick.height);
  }

  ctx.fillStyle = '#f2efe9';
  ctx.fillRect(paddle.x, HEIGHT - 40, paddle.width, paddle.height);

  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f2efe9';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Score: ${score}`, 20, 32);

  if (state === 'over') {
    ctx.fillStyle = 'rgba(15, 15, 22, 0.86)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#34343f';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('Game over', WIDTH / 2, HEIGHT / 2 - 24);

    ctx.fillStyle = '#2c2c36';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(`Final score: ${score}`, WIDTH / 2, HEIGHT / 2 + 16);
    ctx.fillText('Press Enter to play again', WIDTH / 2, HEIGHT / 2 + 48);
  }
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

reset();
requestAnimationFrame(loop);
