import { ZONES } from "./game.js";

// ---------- ダイヤルの描画 ----------
// 角度は 左端=0° 、真上=90° 、右端=180°
const C = 200, R = 170;
const COLORS = { 2: "#7fd1c1", 3: "#ffc857", 4: "#ff7a59" };
const svg = document.getElementById("dial");
const zones = document.getElementById("zones");
const needle = document.getElementById("needle");

const pt = (deg, r = R) => {
  const a = deg * Math.PI / 180;
  return [C - r * Math.cos(a), C - r * Math.sin(a)];
};
const wedge = (from, to, fill) => {
  const [x1, y1] = pt(from);
  const [x2, y2] = pt(to);
  return `<path d="M${C} ${C}L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}Z" fill="${fill}"/>`;
};

// ---- ゾーン ----
export function showZones(target) {
  const clip = (a, b) => [Math.max(0, a), Math.min(180, b)];
  let html = "";
  for (const z of [...ZONES].reverse()) {                 // 広い順に重ねる
    const [lo, hi] = clip(target - z.half, target + z.half);
    if (hi > lo) html += wedge(lo, hi, COLORS[z.score]);
  }
  let prev = 0;
  for (const z of ZONES) {                                // 狭い順に数字を置く
    const segs = prev === 0
      ? [[target - z.half, target + z.half]]
      : [[target - z.half, target - prev], [target + prev, target + z.half]];
    for (const [a, b] of segs) {
      const [lo, hi] = clip(a, b);
      if (hi - lo < 4) continue;                          // 端で細くなったら数字は省く
      const [x, y] = pt((lo + hi) / 2, 128);
      html += `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central"
        font-size="16" font-weight="700" fill="#12303f">${z.score}</text>`;
    }
    prev = z.half;
  }
  zones.innerHTML = html;
}
export const hideZones = () => { zones.innerHTML = ""; };

// ---- 針 ----
let current = 90;
export function setNeedle(deg) {
  current = deg;
  needle.style.transform = `rotate(${deg - 90}deg)`;
}
export const getNeedle = () => current;

// タイトル画面用:左から振れて中央に落ち着く
export function playIntro() {
  needle.style.transition = "none";
  setNeedle(12);
  needle.getBoundingClientRect();
  needle.style.transition = "";
  requestAnimationFrame(() => setNeedle(90));
}

// ---- ドラッグ ----
let locked = false;
export function setLocked(v) {
  locked = v;
  svg.style.cursor = v ? "default" : "";
}

let dragging = false;
let moved = null;
export const onNeedleMove = fn => { moved = fn; };

const moveTo = e => {
  const rect = svg.getBoundingClientRect();
  const x = (e.clientX - rect.left) * 400 / rect.width - C;
  const y = C - (e.clientY - rect.top) * 220 / rect.height;
  const deg = Math.atan2(Math.max(y, 0), -x) * 180 / Math.PI;
  setNeedle(deg);
  if (moved) moved(deg);
};
svg.addEventListener("pointerdown", e => {
  if (locked) return;
  dragging = true;
  svg.classList.add("drag");
  svg.setPointerCapture(e.pointerId);
  moveTo(e);
});
svg.addEventListener("pointermove", e => { if (dragging) moveTo(e); });
const stop = () => { dragging = false; svg.classList.remove("drag"); };
svg.addEventListener("pointerup", stop);
svg.addEventListener("pointercancel", stop);

