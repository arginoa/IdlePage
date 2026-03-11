import {
  dist,
  len,
  norm,
  rotate,
  seededNoise,
  keepInBounds,
} from "./physics.js";

function pick(arr, rnd) {
  return arr[Math.floor(rnd() * arr.length)];
}

function speedForRadius(r) {
  const base = 220;
  const slow = 0.42;
  return base * Math.pow(r, -slow);
}

function clampForce(x, y, maxMag) {
  const l = Math.hypot(x, y);
  if (l <= maxMag) return { x, y };
  const k = maxMag / (l + 1e-9);
  return { x: x * k, y: y * k };
}

export function createBot(id, x, y, r) {
  const rnd = seededNoise(1337 + id * 99991);

  const personalities = [
    { name: "devourer", prey: 1.25, threat: 0.85, food: 0.75, orbit: 1.0 },
    { name: "scaredycat", prey: 0.75, threat: 1.35, food: 1.1, orbit: 0.6 },
    { name: "trickster", prey: 1.05, threat: 1.0, food: 0.95, orbit: 1.2 },
    { name: "eater", prey: 0.6, threat: 1.1, food: 1.35, orbit: 0.35 },
  ];

  const p = pick(personalities, rnd);

  return {
    id,
    type: "bot",
    name: p.name.toUpperCase(),
    x,
    y,
    vx: 0,
    vy: 0,
    r,
    colorSeed: rnd(),
    brain: {
      rnd,
      p,
      headingX: randSigned(rnd),
      headingY: randSigned(rnd),
      lastMode: "food",
      wobble: rnd() * 10,
    },
  };
}

function randSigned(rnd) {
  return rnd() * 2 - 1;
}

function computeFoodVector(bot, pellets) {
  if (pellets.length === 0) return { x: 0, y: 0 };

  // Find nearest N pellets and move toward their centroid
  const N = 14;
  let nearest = [];
  for (let i = 0; i < pellets.length; i++) {
    const p = pellets[i];
    const d = Math.hypot(p.x - bot.x, p.y - bot.y);
    nearest.push({ p, d });
  }
  nearest.sort((a, b) => a.d - b.d);
  nearest = nearest.slice(0, Math.min(N, nearest.length));

  let cx = 0;
  let cy = 0;
  let wsum = 0;

  for (const it of nearest) {
    const w = 1 / (it.d + 60);
    cx += it.p.x * w;
    cy += it.p.y * w;
    wsum += w;
  }

  if (wsum <= 1e-9) return { x: 0, y: 0 };
  cx /= wsum;
  cy /= wsum;

  return { x: cx - bot.x, y: cy - bot.y };
}

function computeThreatVector(bot, cells) {
  let fx = 0;
  let fy = 0;

  for (const c of cells) {
    if (c === bot) continue;
    if (c.r <= bot.r * 1.08) continue;

    const dx = bot.x - c.x;
    const dy = bot.y - c.y;
    const d = Math.hypot(dx, dy);
    const dangerRange = c.r + bot.r + 520;

    if (d < dangerRange) {
      const k = (dangerRange - d) / (dangerRange + 1e-9);
      const rep = (k * k * 1400) / (d + 1);
      fx += (dx / (d + 1e-9)) * rep;
      fy += (dy / (d + 1e-9)) * rep;
    }
  }

  return { x: fx, y: fy };
}

function computePreyVector(bot, cells) {
  let best = null;
  let bestScore = -Infinity;

  for (const c of cells) {
    if (c === bot) continue;
    if (c.r >= bot.r * 0.94) continue;

    const d = dist(bot, c);
    const score = (bot.r - c.r) / (d + 1);

    if (score > bestScore && d < 900) {
      bestScore = score;
      best = c;
    }
  }

  if (!best) return { x: 0, y: 0 };

  // Intercept prediction: chase where target will be
  const predictT = 0.55;
  const tx = best.x + best.vx * predictT;
  const ty = best.y + best.vy * predictT;

  return { x: tx - bot.x, y: ty - bot.y };
}

function wallRepel(bot, world) {
  const margin = 240;
  let fx = 0;
  let fy = 0;

  const left = bot.x - bot.r;
  const right = world.w - (bot.x + bot.r);
  const top = bot.y - bot.r;
  const bottom = world.h - (bot.y + bot.r);

  if (left < margin) fx += (margin - left) * 3.2;
  if (right < margin) fx -= (margin - right) * 3.2;
  if (top < margin) fy += (margin - top) * 3.2;
  if (bottom < margin) fy -= (margin - bottom) * 3.2;

  return { x: fx, y: fy };
}

function orbitTrick(bot, player, strength, rnd) {
  const d = dist(bot, player);
  if (d < 260 || d > 980) return { x: 0, y: 0 };
  if (bot.r < player.r * 1.06) return { x: 0, y: 0 };

  const dx = player.x - bot.x;
  const dy = player.y - bot.y;
  const n = norm(dx, dy);

  // Tangential direction: perpendicular to player vector
  const side = bot.id % 2 === 0 ? 1 : -1;
  const tx = -n.y * side;
  const ty = n.x * side;

  // Add small wobble so it feels alive
  const wob = (rnd() - 0.5) * 0.12;
  const rot = rotate(tx, ty, wob);

  const k = strength * 520;
  return { x: rot.x * k, y: rot.y * k };
}

function pincerAim(bot, targetVec) {
  const angle = (bot.id % 2 === 0 ? 1 : -1) * (Math.PI / 7.2);
  return rotate(targetVec.x, targetVec.y, angle);
}

export function updateBot(bot, state, dt) {
  const { world, pellets, cells, player } = state;
  const { rnd, p } = bot.brain;

  const vFood = computeFoodVector(bot, pellets);
  const vPrey = computePreyVector(bot, cells);
  const vThreat = computeThreatVector(bot, cells);
  const vWall = wallRepel(bot, world);

  // Mode decision: if threat is strong, flee. Else sometimes hunt.
  const threatMag = len(vThreat.x, vThreat.y);
  const preyMag = len(vPrey.x, vPrey.y);

  let mode = "food";
  if (threatMag > 220) mode = "flee";
  else if (preyMag > 1 && rnd() > 0.35) mode = "hunt";
  else mode = "food";

  bot.brain.lastMode = mode;

  // Combine forces with personality weights
  let fx = 0;
  let fy = 0;

  if (mode === "flee") {
    fx += vThreat.x * (p.threat * 1.35);
    fy += vThreat.y * (p.threat * 1.35);
    fx += vWall.x * 1.2;
    fy += vWall.y * 1.2;
    fx += vFood.x * (p.food * 0.25);
    fy += vFood.y * (p.food * 0.25);
  } else if (mode === "hunt") {
    // Hunt chooses between prey vector and player if player is smaller
    let huntVec = vPrey;

    if (player && player.r < bot.r * 0.92) {
      const dx = (player.x + player.vx * 0.6) - bot.x;
      const dy = (player.y + player.vy * 0.6) - bot.y;
      huntVec = { x: dx, y: dy };
      huntVec = pincerAim(bot, huntVec);

      const orbit = orbitTrick(bot, player, p.orbit, rnd);
      fx += orbit.x;
      fy += orbit.y;
    }

    fx += huntVec.x * (p.prey * 1.0);
    fy += huntVec.y * (p.prey * 1.0);
    fx += vThreat.x * (p.threat * 0.85);
    fy += vThreat.y * (p.threat * 0.85);
    fx += vWall.x * 0.85;
    fy += vWall.y * 0.85;
    fx += vFood.x * (p.food * 0.18);
    fy += vFood.y * (p.food * 0.18);
  } else {
    fx += vFood.x * (p.food * 1.2);
    fy += vFood.y * (p.food * 1.2);
    fx += vThreat.x * (p.threat * 0.9);
    fy += vThreat.y * (p.threat * 0.9);
    fx += vWall.x * 0.75;
    fy += vWall.y * 0.75;
  }

  // Add tiny wander so they do not look robotic
  bot.brain.wobble += dt;
  const wander = (Math.sin(bot.brain.wobble * 0.9) + Math.cos(bot.brain.wobble * 0.63)) * 0.5;
  fx += wander * 16;
  fy += -wander * 11;

  // Clamp desired force then steer with heading smoothing
  const capped = clampForce(fx, fy, 1400);
  const desired = norm(capped.x, capped.y);

  const smooth = 1 - Math.exp(-dt * 5.2);
  bot.brain.headingX += (desired.x - bot.brain.headingX) * smooth;
  bot.brain.headingY += (desired.y - bot.brain.headingY) * smooth;

  const heading = norm(bot.brain.headingX, bot.brain.headingY);
  const speed = speedForRadius(bot.r) * (0.9 + rnd() * 0.25);

  bot.vx = heading.x * speed;
  bot.vy = heading.y * speed;

  bot.x += bot.vx * dt;
  bot.y += bot.vy * dt;

  keepInBounds(bot, world);
}