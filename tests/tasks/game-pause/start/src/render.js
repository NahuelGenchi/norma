const WORLD_WIDTH = 800;

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawWater(ctx, state) {
  const width = WORLD_WIDTH;
  const height = state.worldHeight;
  ctx.fillStyle = '#1a6f92';
  ctx.fillRect(-40, -40, width + 80, height + 80);

  ctx.fillStyle = '#2380a6';
  const drift = ((state.rippleTime * 72) % 96 + 96) % 96;
  for (let row = -1; row < 14; row += 1) {
    const y = row * 96 + drift - 48;
    for (let col = 0; col < 5; col += 1) {
      const sway = Math.sin(state.rippleTime * 0.9 + row * 0.7 + col * 1.3) * 14;
      const x = ((col * 190 + (row % 2 === 0 ? 0 : 95) + sway) % (width + 180) + width + 180) % (width + 180) - 90;
      roundedRect(ctx, x, y + (col % 2) * 30, 112, 10, 5);
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(214, 240, 248, 0.32)';
  for (let i = 0; i < 16; i += 1) {
    const y = ((i * 67 + state.rippleTime * 40) % (height + 40) + height + 40) % (height + 40) - 20;
    const x = 46 + ((i * 149) % 700);
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBanks(ctx, state) {
  const width = WORLD_WIDTH;
  const height = state.worldHeight;
  ctx.fillStyle = '#2f6b47';
  ctx.fillRect(-40, -40, 68, height + 80);
  ctx.fillRect(width - 28, -40, 68, height + 80);
  ctx.fillStyle = '#3d8258';
  ctx.fillRect(-40, -40, 52, height + 80);
  ctx.fillRect(width - 12, -40, 52, height + 80);
  ctx.fillStyle = '#573f2a';
  ctx.fillRect(24, -40, 6, height + 80);
  ctx.fillRect(width - 30, -40, 6, height + 80);
}

function drawRock(ctx, rock) {
  const points = rock.shape.length;
  ctx.beginPath();
  for (let i = 0; i < points; i += 1) {
    const angle = rock.rotation + (i / points) * Math.PI * 2;
    const radius = rock.radius * rock.shape[i];
    const x = rock.x + Math.cos(angle) * radius;
    const y = rock.y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#7d8790';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#48525c';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(rock.x - rock.radius * 0.28, rock.y - rock.radius * 0.3, rock.radius * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = '#a4adb5';
  ctx.fill();
}

function drawBoat(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = 'rgba(6, 30, 45, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 21, 34, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(240, 250, 255, 0.55)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-24, 27);
  ctx.lineTo(-10, 32);
  ctx.moveTo(24, 27);
  ctx.lineTo(10, 32);
  ctx.stroke();

  // Hull
  ctx.beginPath();
  ctx.moveTo(-31, 2);
  ctx.lineTo(-17, 22);
  ctx.lineTo(17, 22);
  ctx.lineTo(31, 2);
  ctx.closePath();
  ctx.fillStyle = '#f3ecdc';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#a89d86';
  ctx.stroke();

  // Sail, left and right halves
  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.lineTo(-21, 2);
  ctx.lineTo(0, 2);
  ctx.closePath();
  ctx.fillStyle = '#fffdf8';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.lineTo(21, 2);
  ctx.lineTo(0, 2);
  ctx.closePath();
  ctx.fillStyle = '#efe8d8';
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.lineTo(0, 2);
  ctx.strokeStyle = '#b5ab96';
  ctx.stroke();

  ctx.restore();
}

export function drawScene(ctx, state, pixelWidth, pixelHeight) {
  if (!(pixelWidth > 0) || !(pixelHeight > 0)) return;
  const scale = pixelWidth / WORLD_WIDTH;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pixelWidth, pixelHeight);

  const shakeX = state.shake > 0 ? Math.sin(state.time * 83) * state.shake * 10 : 0;
  const shakeY = state.shake > 0 ? Math.cos(state.time * 71) * state.shake * 8 : 0;
  ctx.setTransform(scale, 0, 0, scale, shakeX * scale, shakeY * scale);

  drawWater(ctx, state);
  drawBanks(ctx, state);
  for (const rock of state.rocks) drawRock(ctx, rock);
  drawBoat(ctx, state.boat.x, state.boat.y);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
