import { playIntro, showZones, setNeedle, setLocked } from "./dial.js";
import { initSetup } from "./setup.js";
import { initPlay, beginGame } from "./play.js";
import { initResult, renderResult } from "./result.js";
import { createGame, startRound } from "./game.js";
import { initOnline } from "./lobby.js";

const dialFigure = document.querySelector(".dial");
const screens = document.querySelectorAll("[data-screen]");

function showScreen(name) {
  screens.forEach(s => { s.hidden = s.dataset.screen !== name; });
  const slot = document.querySelector(`[data-screen="${name}"] .dial-slot`);
  if (slot) slot.append(dialFigure);
  setLocked(name === "play" || name === "oplay");   // プレイ中は、針を直接動かさせない
  window.scrollTo(0, 0);
}

// タイトル画面に戻るときは、見本のゾーンと針の位置に戻す
function goTitle() {
  showZones(72);
  setNeedle(90);
  showScreen("title");
}

// ---- 起動 ----
showZones(72);
playIntro();

// ---- タイトル画面 ----
const dlg = document.getElementById("rulesDialog");
document.getElementById("start").addEventListener("click", () => showScreen("setup"));
document.getElementById("rules").addEventListener("click", () => dlg.showModal());
document.getElementById("closeRules").addEventListener("click", () => dlg.close());
initOnline({ showScreen, goTitle });
document.getElementById("online").addEventListener("click", () => showScreen("online"));

// ---- ゲームの開始 ----
let lastConfig = null;   // 「もう一度」のために、設定を覚えておく
function newGame(config) {
  lastConfig = config;
  const game = createGame(config);
  startRound(game);
  beginGame(game);
  showScreen("play");
}

initSetup({ onBack: () => showScreen("title"), onStart: newGame });
initPlay({
  onGameEnd: game => { renderResult(game); showScreen("result"); },
  onQuit: goTitle,
});
initResult({ onAgain: () => newGame(lastConfig), onTitle: goTitle });
