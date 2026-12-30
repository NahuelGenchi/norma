const WORLD_WIDTH = 800;
const WORLD_HEIGHT = 500;

function drawLeafShape(ctx, x, y, length, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.5, -length * 0.34, length, 0);
  ctx.quadraticCurveTo(length * 0.5, length * 0.34, 0, 0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawGarden(ctx, state) {
  ctx.fillStyle = '#08130f';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  sky.addColorStop(0, '#0b1a24');
  sky.addColorStop(0.55, '#0c2119');
  sky.addColorStop(1, '#08140e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  ctx.fillStyle = '#132c2a';
  ctx.beginPath();
  ctx.moveTo(0, WORLD_HEIGHT);
  ctx.lineTo(0, 350);
  ctx.quadraticCurveTo(180, 300, 360, 370);
  ctx.quadraticCurveTo(560, 440, WORLD_WIDTH, 330);
  ctx.lineTo(WORLD_WIDTH, WORLD_HEIGHT);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 22; i += 1) {
    const x = (i * 173 + 40) % WORLD_WIDTH;
    const y = 80 + ((i * 97) % 330);
    const twinkle = 0.35 + 0.3 * Math.sin(state.time * 1.4 + i);
    ctx.beginPath();
    ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(224, 242, 180, ${twinkle.toFixed(2)})`;
    ctx.fill();
  }

  for (let i = 0; i < 12; i += 1) {
    const x = i * 76 - 20;
    const base = WORLD_HEIGHT - 22 + Math.sin(i * 1.7) * 10;
    drawLeafShape(ctx, x, base, 66 + (i % 4) * 16, -0.9 - (i % 3) * 0.28, i % 2 ? '#123a27' : '#174a32');
    drawLeafShape(ctx, x + 34, base + 8, 54 + (i % 3) * 14, -0.45, '#0e2a1e');
  }

  ctx.strokeStyle = '#1d4634';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(44, 0);
  ctx.quadraticCurveTo(100, 150, 64, 320);
  ctx.stroke();
  drawLeafShape(ctx, 70, 110, 74, 0.35, '#1b5136');
  drawLeafShape(ctx, 78, 190, 62, 2.6, '#15412c');
  drawLeafShape(ctx, 58, 260, 56, 0.2, '#205d3e');
}

function drawWeb(ctx, web) {
  const r = web.radius;
  ctx.save();
  ctx.translate(web.x, web.y);
  ctx.rotate(web.phase * 0.25);
  ctx.strokeStyle = 'rgba(214, 230, 236, 0.78)';
  ctx.lineWidth = 1.6;
  const spokes = 8;
  for (let i = 0; i < spokes; i += 1) {
    const a = (i / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  for (let ring = 1; ring <= 3; ring += 1) {
    const rr = (r * ring) / 3;
    ctx.beginPath();
    for (let i = 0; i <= spokes; i += 1) {
      const a = (i / spokes) * Math.PI * 2;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawLantern(ctx, lantern) {
  const glow = 0.78 + 0.1 * Math.sin(lantern.glow);
  ctx.fillStyle = 'rgba(255, 199, 88, 0.12)';
  ctx.beginPath();
  ctx.arc(lantern.x, lantern.y, 108 * glow, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 205, 96, 0.2)';
  ctx.beginPath();
  ctx.arc(lantern.x, lantern.y, 68 * glow, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#4a3a2a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(lantern.x, lantern.y - 38);
  ctx.lineTo(lantern.x, 22);
  ctx.lineTo(lantern.x - 26, 12);
  ctx.stroke();

  ctx.fillStyle = '#2b241c';
  ctx.fillRect(lantern.x - 22, lantern.y - 32, 44, 10);
  ctx.fillRect(lantern.x - 20, lantern.y + 22, 40, 10);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(lantern.x - 16, lantern.y - 22, 32, 44);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.ellipse(lantern.x, lantern.y, 7, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2e22';
  ctx.lineWidth = 3;
  ctx.strokeRect(lantern.x - 16, lantern.y - 22, 32, 44);
  ctx.beginPath();
  ctx.moveTo(lantern.x, lantern.y - 22);
  ctx.lineTo(lantern.x, lantern.y + 22);
  ctx.stroke();
}

function drawMoth(ctx, moth, time) {
  const flap = 0.55 + Math.abs(Math.sin(moth.wing)) * 0.45;
  ctx.save();
  ctx.translate(moth.x, moth.y);
  ctx.fillStyle = 'rgba(18, 40, 30, 0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 24, 26, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f1dfae';
  ctx.beginPath();
  ctx.ellipse(-14, -6, 22, 15 * flap, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(14, -6, 22, 15 * flap, 0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c9a76b';
  ctx.beginPath();
  ctx.ellipse(-10, 10, 13, 10 * flap, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(10, 10, 13, 10 * flap, 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e8d7b0';
  ctx.beginPath();
  ctx.ellipse(0, 2, 6, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a3b26';
  ctx.beginPath();
  ctx.arc(0, -18, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d6c39a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2, -22);
  ctx.quadraticCurveTo(-14, -38, -20, -32);
  ctx.moveTo(2, -22);
  ctx.quadraticCurveTo(14, -38, 20, -32);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 240, 180, 0.8)';
  ctx.beginPath();
  ctx.arc(-14, -8, 3, 0, Math.PI * 2);
  ctx.arc(14, -8, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawScene(ctx, state, pixelWidth, pixelHeight) {
  if (!(pixelWidth > 0) || !(pixelHeight > 0)) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pixelWidth, pixelHeight);
  const scale = Math.min(pixelWidth / WORLD_WIDTH, pixelHeight / WORLD_HEIGHT);
  const offsetX = (pixelWidth - WORLD_WIDTH * scale) / 2;
  const offsetY = (pixelHeight - WORLD_HEIGHT * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  drawGarden(ctx, state);
  for (const web of state.webs) drawWeb(ctx, web);
  if (state.lantern) drawLantern(ctx, state.lantern);
  if (state.moth) drawMoth(ctx, state.moth, state.time);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(230, 240, 220, ${(state.flash * 0.22).toFixed(2)})`;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
