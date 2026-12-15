import { getResult } from "./game.js";

const titleEl = document.getElementById("resultTitle");
const detailEl = document.getElementById("resultDetail");

export function renderResult(game) {
  const r = getResult(game);
  if (game.mode === "coop") {
    titleEl.textContent = `合計 ${r.total} 点`;
    detailEl.textContent = `満点は ${r.max} 点でした`;
  } else {
    titleEl.textContent = r.winner ? `${r.winner.name} の勝ち!` : "引き分け!";
    detailEl.textContent = game.teams.map(t => `${t.name} ${t.score}点`).join("  /  ");
  }
}

export function initResult({ onAgain, onTitle }) {
  document.getElementById("resultAgain").addEventListener("click", onAgain);
  document.getElementById("resultToTitle").addEventListener("click", onTitle);
}