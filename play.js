import { showZones, hideZones, setNeedle, getNeedle, setLocked } from "./dial.js";
import { startRound, finishRound, isOver, rerollTopic, setCustomTopic, targetFromSpin } from "./game.js";

const $ = id => document.getElementById(id);
const roundEl = $("playRound"), scoresEl = $("playScores");
const leftEl = $("playLeft"), rightEl = $("playRight");
const msgEl = $("playMessage"), btn = $("playAction");
const spinWrap = $("spinWrap"), wheel = $("wheel");
const topicTools = $("topicTools"), customBox = $("customTopic");
const customLeft = $("customLeft"), customRight = $("customRight"), customError = $("customError");

let game = null;
let phase = "spin";
let roundNo = 1;
let spinning = false;
let onGameEnd = null;
let spinTimer = null;
let onQuit = null;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function renderHeader() {
  roundEl.textContent = `ラウンド ${roundNo} / ${game.totalRounds}`;
  scoresEl.textContent = game.teams.map(t => `${t.name} ${t.score}点`).join("  /  ");
  const [left, right] = game.topic;
  leftEl.textContent = left;
  rightEl.textContent = right;
}

function resetWheel() {
  wheel.style.transition = "none";
  wheel.style.transform = "rotate(0deg)";
  wheel.getBoundingClientRect();     // 反映させてから、アニメーションを戻す
  wheel.style.transition = "";
}

// 段階に入るたびに、メッセージ・ボタン・ダイヤルの状態をまとめて切り替える
function enter(next) {
  phase = next;
  const g = game;
  spinWrap.hidden = next !== "spin";
  topicTools.hidden = next !== "spin";

  if (next === "spin") {
    hideZones();
    setLocked(true);
    setNeedle(90);
    resetWheel();
    customBox.open = false;
    customLeft.value = customRight.value = "";
    customError.textContent = "";
    msgEl.textContent = "お題を確認して、ダイヤルを回して正解の位置を決めましょう";
    btn.textContent = "ダイヤルを回す";
  } else if (next === "ready") {
    msgEl.textContent = `出題者は ${g.psychic} さんです。${g.psychic} さん以外は、画面から目をそらしてください`;
    btn.textContent = "正解の位置を見る";
  } else if (next === "view") {
    showZones(g.target);
    msgEl.textContent = "位置を覚えたら「かくす」を押してください";
    btn.textContent = "かくす";
  } else if (next === "clue") {
    hideZones();
    msgEl.textContent = `${g.psychic} さん、2つの言葉の間で位置を表すヒントを、言葉1つで伝えてください`;
    btn.textContent = "ヒントを言った";
  } else if (next === "guess") {
    setLocked(false);
    msgEl.textContent = "みんなで相談して、針を動かして位置を決めましょう";
    btn.textContent = "決定";
  }
}

// ルーレットを回して、止まった角度から正解位置を決める
function spin() {
  if (spinning) return;
  spinning = true;
  btn.disabled = true;
  topicTools.hidden = true;
  msgEl.textContent = "ダイヤルを回しています…";
  const rotation = 1080 + Math.random() * 360;
  wheel.style.transform = `rotate(${rotation}deg)`;
  spinTimer = setTimeout(() => {
    game.target = targetFromSpin(rotation);
    spinning = false;
    btn.disabled = false;
    enter("ready");
  }, reduceMotion ? 300 : 2700);
}

function cancelPlay() {
  clearTimeout(spinTimer);
  spinning = false;
  btn.disabled = false;
}

btn.addEventListener("click", () => {
  if (phase === "spin") spin();
  else if (phase === "ready") enter("view");
  else if (phase === "view") enter("clue");
  else if (phase === "clue") enter("guess");
  else if (phase === "guess") {
    const score = finishRound(game, getNeedle());
    setLocked(true);
    showZones(game.target);
    renderHeader();
    phase = "reveal";
    msgEl.textContent = score > 0
      ? `${score}点!${game.team.name} に加点されました`
      : "残念、0点でした";
    btn.textContent = isOver(game) ? "結果を見る" : "次のラウンドへ";
  } else if (phase === "reveal") {
    if (isOver(game)) {
      onGameEnd(game);
    } else {
      startRound(game);
      roundNo = game.round + 1;
      renderHeader();
      enter("spin");
    }
  }
});

// ---- お題の変更 ----
$("shuffleTopic").addEventListener("click", () => {
  rerollTopic(game);
  renderHeader();
});
$("customApply").addEventListener("click", () => {
  if (setCustomTopic(game, customLeft.value, customRight.value)) {
    renderHeader();
    customBox.open = false;
    customLeft.value = customRight.value = "";
    customError.textContent = "";
  } else {
    customError.textContent = "左右の言葉を、別々に入力してください";
  }
});

// ---- タイトルへ戻る(確認つき) ----
const quitDialog = $("quitDialog");
$("quitBtn").addEventListener("click", () => quitDialog.showModal());
$("quitCancel").addEventListener("click", () => quitDialog.close());
$("quitOk").addEventListener("click", () => {
  quitDialog.close();
  cancelPlay();
  onQuit();
});

export function initPlay({ onGameEnd: end, onQuit: quit }) {
  onGameEnd = end;
  onQuit = quit;
}

export function beginGame(g) {
  cancelPlay();          // 前のゲームの回転中タイマーが残っていても止める
  game = g;
  roundNo = 1;
  renderHeader();
  enter("spin");
}