import { createBot, updateBot } from "./bots.js";
import { circleEatCheck, keepInBounds, massToRadius, randRange } from "./physics.js";
import { render } from "./render.js";

function speedForRadius(r) {
  const base = 360;
  const slow = 0.42;
  return base * Math.pow(r, -slow);
}

function makePellet(world) {
  return {
    x: randRange(30, world.w - 30),
    y: randRange(30, world.h - 30),
    r: randRange(3.2, 5.6),
    mass: randRange(12, 20),
  };
}

function spawnPellets(world, count) {
  const pellets = [];
  for (let i = 0; i < count; i++) pellets.push(makePellet(world));
  return pellets;
}

function spawnBots(world, count) {
  const bots = [];
  for (let i = 0; i < count; i++) {
    const r = randRange(18, 38);
    bots.push(
      createBot(
        i + 1,
        randRange(200, world.w - 200),
        randRange(200, world.h - 200),
        r
      )
    );
  }
  return bots;
}

function eatPellets(cell, pellets, world) {
  for (let i = pellets.length - 1; i >= 0; i--) {
    const p = pellets[i];
    const dx = p.x - cell.x;
    const dy = p.y - cell.y;
    const d = Math.hypot(dx, dy);
    if (d < cell.r + p.r * 0.25) {
      const cellMass = cell.r * cell.r;
      const newMass = cellMass + p.mass;
      cell.r = massToRadius(newMass);

      pellets.splice(i, 1);
      pellets.push(makePellet(world));
    }
  }
}

function totalPlayerMass(playerCells) {
  let m = 0;
  for (const c of playerCells) m += c.r * c.r;
  return m;
}

function playerCentroid(playerCells) {
  let mx = 0;
  let my = 0;
  let mvx = 0;
  let mvy = 0;
  let wsum = 0;

  for (const c of playerCells) {
    const w = c.r * c.r;
    mx += c.x * w;
    my += c.y * w;
    mvx += c.vx * w;
    mvy += c.vy * w;
    wsum += w;
  }

  if (wsum <= 1e-9) {
    return { x: 0, y: 0, vx: 0, vy: 0, r: 0 };
  }

  return {
    x: mx / wsum,
    y: my / wsum,
    vx: mvx / wsum,
    vy: mvy / wsum,
    r: Math.sqrt(wsum),
  };
}

function largestPlayerCell(playerCells) {
  let best = playerCells[0];
  for (const c of playerCells) if (c.r > best.r) best = c;
  return best;
}

function resolveEatingWithPlayerMerge(allCells, world, pellets, nowMs) {
  const sorted = allCells.slice().sort((a, b) => b.r - a.r);

  for (let i = 0; i < sorted.length; i++) {
    const big = sorted[i];
    for (let j = sorted.length - 1; j >= 0; j--) {
      const small = sorted[j];
      if (big === small) continue;
      if (small.dead) continue;

      const bothPlayer = big.type === "player" && small.type === "player";
      if (bothPlayer) {
        const mergeAllowed = nowMs >= big.mergeAt && nowMs >= small.mergeAt;
        if (!mergeAllowed) continue;
      }

      if (circleEatCheck(big, small)) {
        const bigMass = big.r * big.r;
        const smallMass = small.r * small.r;
        big.r = massToRadius(bigMass + smallMass);
        small.dead = true;

        if (small.type !== "player") {
          const burst = 14;
          for (let k = 0; k < burst; k++) {
            pellets.push({
              x: small.x + randRange(-40, 40),
              y: small.y + randRange(-40, 40),
              r: randRange(3.1, 5.3),
              mass: randRange(10, 18),
            });
          }
        }
      }
    }
  }
}

export function createGameEngine(canvas) {
  const ctx = canvas.getContext("2d", { alpha: true });

  const world = { w: 5200, h: 5200 };

  const MERGE_DELAY_MS = 6500;
  const MAX_PLAYER_CELLS = 8;
  const MIN_SPLIT_MASS = 650; 
  const SPLIT_BOOST = 980; 

  const makePlayerCell = (id, x, y, r, nowMs) => ({
    id,
    type: "player",
    name: "YOU",
    x,
    y,
    vx: 0,
    vy: 0,
    r,
    colorSeed: 0.12,
    dead: false,
    mergeAt: nowMs + MERGE_DELAY_MS,
  });

  let timeMs = 0;
  let playerCells = [makePlayerCell(0, world.w * 0.5, world.h * 0.5, 28, 0)];

  let bots = spawnBots(world, 16);
  let pellets = spawnPellets(world, 680);

  const input = {
    pointerX: 0,
    pointerY: 0,
    hasPointer: false,
  };

  let raf = 0;
  let last = 0;
  let running = false;

  function resize() {
    const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();

    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!input.hasPointer) {
      input.pointerX = rect.width / 2;
      input.pointerY = rect.height / 2;
    }
  }

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    input.pointerX = e.clientX - rect.left;
    input.pointerY = e.clientY - rect.top;
    input.hasPointer = true;
  }

  function onPointerMove(e) {
    setPointerFromEvent(e);
  }

  function onPointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    setPointerFromEvent(e);
  }

  function onPointerUp(e) {
    setPointerFromEvent(e);
  }

  function onPointerLeave() {}

  function split() {
    if (!input.hasPointer) return;
    if (playerCells.length >= MAX_PLAYER_CELLS) return;

    const biggest = largestPlayerCell(playerCells);
    const mass = biggest.r * biggest.r;
    if (mass < MIN_SPLIT_MASS) return;

    const halfMass = mass * 0.5;
    const newR = massToRadius(halfMass);
    biggest.r = newR;

    const centroid = playerCentroid(playerCells);
    const view = { w: canvas.clientWidth, h: canvas.clientHeight };
    const left = centroid.x - view.w / 2;
    const top = centroid.y - view.h / 2;
    const targetWorldX = left + input.pointerX;
    const targetWorldY = top + input.pointerY;

    const dx = targetWorldX - biggest.x;
    const dy = targetWorldY - biggest.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;

    const newId = Math.floor(Math.random() * 1e9);
    const newCell = makePlayerCell(
      newId,
      biggest.x + nx * (biggest.r + newR + 6),
      biggest.y + ny * (biggest.r + newR + 6),
      newR,
      timeMs
    );

    newCell.vx = nx * SPLIT_BOOST;
    newCell.vy = ny * SPLIT_BOOST;

    // Reset merge timers so you cannot instantly recombine
    biggest.mergeAt = timeMs + MERGE_DELAY_MS;
    newCell.mergeAt = timeMs + MERGE_DELAY_MS;

    playerCells.push(newCell);
  }

  function onKeyDown(e) {
    if (e.code === "Space") {
      e.preventDefault();
      if (e.repeat) return;
      split();
    }
  }

  function step(ts) {
    if (!running) return;

    if (!last) last = ts;
    const dtRaw = (ts - last) / 1000;
    const dt = Math.max(0.0, Math.min(0.02, dtRaw));
    last = ts;

    timeMs += dt * 1000;

    const view = { w: canvas.clientWidth, h: canvas.clientHeight };
    const centroid = playerCentroid(playerCells);

    // Player steering for every cell toward the pointer (relative to camera)
    if (!input.hasPointer) {
      for (const c of playerCells) {
        c.vx *= 0.85;
        c.vy *= 0.85;
      }
    } else {
      const left = centroid.x - view.w / 2;
      const top = centroid.y - view.h / 2;
      const targetWorldX = left + input.pointerX;
      const targetWorldY = top + input.pointerY;

      for (const c of playerCells) {
        const dx = targetWorldX - c.x;
        const dy = targetWorldY - c.y;
        const d = Math.hypot(dx, dy);

        if (d > 1) {
          const nx = dx / d;
          const ny = dy / d;
          const speed = speedForRadius(c.r);
          const ease = Math.min(1, d / 140);
          const desiredVx = nx * speed * ease;
          const desiredVy = ny * speed * ease;

          // Smooth acceleration so it feels nicer
          const accel = 1 - Math.exp(-dt * 9.5);
          c.vx += (desiredVx - c.vx) * accel;
          c.vy += (desiredVy - c.vy) * accel;
        } else {
          c.vx *= 0.85;
          c.vy *= 0.85;
        }
      }
    }

    // Integrate positions
    for (const c of playerCells) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      keepInBounds(c, world);

      // Split impulse damping
      c.vx *= 0.992;
      c.vy *= 0.992;
    }

    // Bot updates. Use a proxy so bots have one "player" target
    const playerProxy = {
      ...centroid,
      type: "player",
      name: "YOU",
    };

    const cellsForBots = [...playerCells, ...bots];
    for (const b of bots) updateBot(b, { world, pellets, cells: cellsForBots, player: playerProxy }, dt);

    // Eating pellets
    for (const c of playerCells) eatPellets(c, pellets, world);
    for (const b of bots) eatPellets(b, pellets, world);

    // Eating and merging
    resolveEatingWithPlayerMerge([...playerCells, ...bots], world, pellets, timeMs);

    // Clean up dead
    playerCells = playerCells.filter((c) => !c.dead);
    bots = bots.filter((b) => !b.dead);

    // Respawn bots
    while (bots.length < 16) {
      const id = Math.floor(Math.random() * 1e9);
      const r = randRange(18, 36);
      bots.push(
        createBot(
          id,
          randRange(200, world.w - 200),
          randRange(200, world.h - 200),
          r
        )
      );
    }

    // If you lose all cells, respawn
    if (playerCells.length === 0) {
      playerCells = [makePlayerCell(0, world.w * 0.5, world.h * 0.5, 28, timeMs)];
      input.hasPointer = false;
    }

    render(ctx, { world, playerCells, bots, pellets }, view);

    raf = requestAnimationFrame(step);
  }

  function start() {
    if (running) return;
    running = true;
    last = 0;

    resize();
    window.addEventListener("resize", resize);

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerLeave);

    window.addEventListener("keydown", onKeyDown, { passive: false });

    raf = requestAnimationFrame(step);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);

    window.removeEventListener("resize", resize);

    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointerleave", onPointerLeave);

    window.removeEventListener("keydown", onKeyDown);
  }

  return { start, stop };
}