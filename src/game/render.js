import { clamp } from "./physics.js";

function hashColor(seed) {
  const h = Math.floor(seed * 360);
  return `hsl(${h} 80% 60%)`;
}

function drawGrid(ctx, cam, view, world) {
  const grid = 120;
  const startX = Math.floor((cam.x - view.w / 2) / grid) * grid;
  const endX = Math.floor((cam.x + view.w / 2) / grid) * grid;
  const startY = Math.floor((cam.y - view.h / 2) / grid) * grid;
  const endY = Math.floor((cam.y + view.h / 2) / grid) * grid;

  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;

  for (let x = startX; x <= endX; x += grid) {
    const sx = x - (cam.x - view.w / 2);
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, view.h);
    ctx.stroke();
  }

  for (let y = startY; y <= endY; y += grid) {
    const sy = y - (cam.y - view.h / 2);
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(view.w, sy);
    ctx.stroke();
  }

  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 2;

  const left = 0 - (cam.x - view.w / 2);
  const top = 0 - (cam.y - view.h / 2);
  ctx.strokeRect(left, top, world.w, world.h);
  ctx.restore();
}

function drawPellets(ctx, cam, view, pellets) {
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = "rgba(255,255,255,0.75)";

  const left = cam.x - view.w / 2;
  const top = cam.y - view.h / 2;

  for (const p of pellets) {
    const x = p.x - left;
    const y = p.y - top;
    if (x < -20 || y < -20 || x > view.w + 20 || y > view.h + 20) continue;

    ctx.beginPath();
    ctx.arc(x, y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCell(ctx, cam, view, cell) {
  const left = cam.x - view.w / 2;
  const top = cam.y - view.h / 2;
  const x = cell.x - left;
  const y = cell.y - top;

  if (
    x < -cell.r - 50 ||
    y < -cell.r - 50 ||
    x > view.w + cell.r + 50 ||
    y > view.h + cell.r + 50
  ) {
    return;
  }

  const isPlayer = cell.type === "player";
  const color = isPlayer ? "rgba(255,255,255,0.86)" : hashColor(cell.colorSeed);

  ctx.save();

  ctx.globalAlpha = 0.35;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, cell.r * 1.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.92;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, cell.r, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = clamp(cell.r * 0.08, 2, 7);
  ctx.beginPath();
  ctx.arc(x, y, cell.r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.9;
  ctx.fillStyle = isPlayer ? "rgba(0,0,0,0.7)" : "rgba(0,0,0,0.65)";
  ctx.font = `${Math.max(12, Math.floor(cell.r * 0.42))}px ui-sans-serif, system-ui`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(isPlayer ? "YOU" : cell.name, x, y);

  ctx.restore();
}

function playerCam(playerCells) {
  let mx = 0;
  let my = 0;
  let wsum = 0;

  for (const c of playerCells) {
    const w = c.r * c.r;
    mx += c.x * w;
    my += c.y * w;
    wsum += w;
  }

  if (wsum <= 1e-9) return { x: 0, y: 0 };
  return { x: mx / wsum, y: my / wsum };
}

export function render(ctx, state, view) {
  const { world, playerCells, bots, pellets } = state;

  const cam = playerCam(playerCells);

  ctx.clearRect(0, 0, view.w, view.h);

  drawGrid(ctx, cam, view, world);
  drawPellets(ctx, cam, view, pellets);

  const allCells = [...playerCells, ...bots].slice().sort((a, b) => a.r - b.r);
  for (const c of allCells) drawCell(ctx, cam, view, c);

  let mass = 0;
  for (const c of playerCells) mass += c.r * c.r;

  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font =
    "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  ctx.fillText(`mass: ${Math.floor(mass)}`, 16, view.h - 18);
  ctx.restore();
}