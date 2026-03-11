export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function len(x, y) {
  return Math.hypot(x, y);
}

export function norm(x, y) {
  const l = Math.hypot(x, y);
  if (l <= 1e-9) return { x: 0, y: 0 };
  return { x: x / l, y: y / l };
}

export function rotate(x, y, radians) {
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return { x: x * c - y * s, y: x * s + y * c };
}

export function massToRadius(m) {
  return Math.sqrt(Math.max(1, m));
}

export function radiusToMass(r) {
  return r * r;
}

export function randRange(a, b) {
  return a + Math.random() * (b - a);
}

export function seededNoise(seed) {
  let s = seed >>> 0;
  return function () {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function circleEatCheck(big, small) {
  if (big.r <= small.r * 1.06) return false;
  const d = dist(big, small);
  return d < big.r - small.r * 0.25;
}

export function keepInBounds(entity, world) {
  entity.x = clamp(entity.x, entity.r, world.w - entity.r);
  entity.y = clamp(entity.y, entity.r, world.h - entity.r);
}