import { showZones, hideZones, setNeedle, getNeedle, setLocked, onNeedleMove } from "./dial.js";
import { send, on, getMyId } from "./online.js";
import { hostAction, onHostState, onHostSecret } from "./host.js";

const $ = id => document.getElementById(id);
const roundEl = $("oRound"), scoresEl = $("oScores");
const leftEl = $("oLeft"), rightEl = $("oRight");
const msgEl = $("oMessage"), btn = $("oAction");
const spinWrap = $("oSpinWrap"), wheel = $("oWheel");
const tools = $("oTopicTools"), customBox = $("oCustomTopic");
const customLeft = $("oCustomLeft"), customRight = $("oCustomRight"), customError = $("oCustomError");

const myId = getMyId();
const isGameHost = () => !!state && state.hostId === myId;
let state = null;       // ホストから届いた最新の状態
let target = null;      // 出題者だけが持つ正解位置
let lastPhase = null, lastRound = null;
let showScreen = () => {};
let onExit = () => {};

// ホストなら自分で処理、ホスト以外なら依頼として送る
function dispatch(a) {
  const action = { ...a, from: myId };
  if (isGameHost()) hostAction(action);
  else send("action", action);
}

function resetWheel() {
  wheel.style.transition = "none";
  wheel.style.transform = "rotate(0deg)";
  wheel.getBoundingClientRect();
  wheel.style.transition = "";
}

function resultText(s) {
  if (s.mode === "coop") return `合計 ${s.teams[0].score} 点(満点は ${s.totalRounds * 4} 点)`;
  const [a, b] = s.teams;
  const head = a.score === b.score ? "引き分け!" : `${(a.score > b.score ? a : b).name} の勝ち!`;
  return `${head} ${a.name} ${a.score}点 / ${b.name} ${b.score}点`;
}

function render() {
  const s = state;
  const team = s.teams[s.teamIndex];
  const isPsychic = myId === s.psychicId;
  const isGuesser = team.members.includes(myId) && !isPsychic;
  const psychic = s.names[s.psychicId] ?? "?";
  const changed = s.phase !== lastPhase || s.round !== lastRound;
  lastPhase = s.phase;
  lastRound = s.round;

  roundEl.textContent = `ラウンド ${s.round} / ${s.totalRounds}`;
  scoresEl.textContent = s.teams.map(t => `${t.name} ${t.score}点`).join("  /  ");
  [leftEl.textContent, rightEl.textContent] = s.topic;

  spinWrap.hidden = !(s.phase === "spin" || s.phase === "spinning");
  tools.hidden = !(s.phase === "spin" && isPsychic);
  btn.hidden = true;
  btn.disabled = false;
  setLocked(true);

  const button = label => { btn.textContent = label; btn.hidden = false; };

  if (s.phase === "spin") {
    hideZones();
    setNeedle(90);
    if (changed) { resetWheel(); customBox.open = false; customError.textContent = ""; }
    if (isPsychic) {
      msgEl.textContent = "お題を確認して、ダイヤルを回して正解の位置を決めましょう";
      button("ダイヤルを回す");
    } else {
      msgEl.textContent = `出題者は ${psychic} さんです。ダイヤルを回すのを待っています`;
    }
  } else if (s.phase === "spinning") {
    if (changed) wheel.style.transform = `rotate(${s.rotation}deg)`;
    msgEl.textContent = "ダイヤルを回しています…";
  } else if (s.phase === "view") {
    if (isPsychic) {
      showZones(target);
      msgEl.textContent = "位置を覚えたら「かくす」を押してください";
      button("かくす");
    } else {
      hideZones();
      msgEl.textContent = `${psychic} さんが正解の位置を確認しています`;
    }
  } else if (s.phase === "clue") {
    hideZones();
    if (isPsychic) {
      msgEl.textContent = "2つの言葉の間で位置を表すヒントを、言葉1つで伝えてください";
      button("ヒントを言った");
    } else {
      msgEl.textContent = `${psychic} さんのヒントを聞きましょう`;
    }
  } else if (s.phase === "guess") {
    hideZones();
    setLocked(!isGuesser);
    if (isGuesser) {
      msgEl.textContent = "みんなで相談して、針を動かして位置を決めましょう";
      button("決定");
    } else if (isPsychic) {
      msgEl.textContent = "みんなが位置を相談しています。静かに待ちましょう";
    } else {
      msgEl.textContent = `${team.name} が予想しています`;
    }
  } else if (s.phase === "reveal") {
    showZones(s.reveal.target);
    setNeedle(s.reveal.guess);
    const last = s.round >= s.totalRounds;
    msgEl.textContent = (s.reveal.score > 0
      ? `${s.reveal.score}点!${team.name} に加点されました` : "残念、0点でした")
      + (isGameHost() ? "" : "(ホストが進めます)");
    if (isGameHost()) button(last ? "結果を見る" : "次のラウンドへ");
  } else if (s.phase === "over") {
    hideZones();
    msgEl.textContent = `${s.reason ? s.reason + "。" : ""}ゲーム終了! ${resultText(s)}`;
    button("タイトルへ");
  }
  if (s.notice) msgEl.textContent = `${s.notice} ${msgEl.textContent}`;
}

function onState(s) {
  const first = !state;
  state = s;
  if (first) showScreen("oplay");
  render();
}

// ---- 通信の受け口 ----
on("state", onState);
on("secret", p => { if (p.to === myId) target = p.target; });
on("needle", p => {
  if (state && state.phase === "guess" && p.from !== myId) setNeedle(p.deg);
});
onHostState(onState);
onHostSecret(t => { target = t; });

// 予想者が針を動かしたら、100msごとに最新の位置を全員へ送る
let needleTimer = null, latest = 90;
onNeedleMove(deg => {
  if (!state || state.phase !== "guess") return;
  latest = deg;
  if (needleTimer) return;
  needleTimer = setTimeout(() => {
    needleTimer = null;
    send("needle", { from: myId, deg: latest });
  }, 100);
});

// ---- ボタン ----
btn.addEventListener("click", () => {
  if (!state) return;
  const p = state.phase;
  if (p === "over") { onExit(); return; }
  btn.disabled = true;              // 二重押し防止(次の状態が届くと戻る)
  if (p === "spin") dispatch({ type: "spin" });
  else if (p === "view") dispatch({ type: "hide" });
  else if (p === "clue") dispatch({ type: "clue-done" });
  else if (p === "guess") dispatch({ type: "submit", deg: getNeedle() });
  else if (p === "reveal") dispatch({ type: "next" });
});

// ---- 部屋を出る(確認つき) ----
const quitDialog = $("oQuitDialog");
$("oQuitBtn").addEventListener("click", () => {
  $("oQuitText").textContent = isGameHost()
    ? "あなたはホストです。部屋を出ると、ゲームが止まって、ほかの人も続けられなくなります。"
    : "部屋を出ます。このゲームには戻れません。";
  quitDialog.showModal();
});
$("oQuitCancel").addEventListener("click", () => quitDialog.close());
$("oQuitOk").addEventListener("click", () => {
  quitDialog.close();
  onExit();      // 部屋を出て、状態をリセットして、タイトルへ戻る(すでにあるもの)
});

$("oShuffle").addEventListener("click", () => dispatch({ type: "topic-next" }));
$("oCustomApply").addEventListener("click", () => {
  const left = customLeft.value.trim(), right = customRight.value.trim();
  if (!left || !right || left === right) {
    customError.textContent = "左右の言葉を、別々に入力してください";
    return;
  }
  dispatch({ type: "topic-custom", left, right });
  customLeft.value = customRight.value = "";
  customError.textContent = "";
  customBox.open = false;
});

export function initOnlinePlay(opts) {
  showScreen = opts.showScreen;
  onExit = opts.onExit;
}

export function resetOnlinePlay() {
  state = null;
  target = null;
  lastPhase = lastRound = null;
  clearTimeout(hostGoneTimer); hostGoneTimer = null;
}

let hostGoneTimer = null;

// 参加者一覧が変わるたびに呼ぶ。ゲームのホストが5秒間いなければ、onGone を呼ぶ
export function checkHost(list, onGone) {
  if (!state) return;
  if (list.some(m => m.id === state.hostId)) {
    clearTimeout(hostGoneTimer);
    hostGoneTimer = null;
  } else if (!hostGoneTimer) {
    hostGoneTimer = setTimeout(() => {
      hostGoneTimer = null;
      resetOnlinePlay();
      onGone();
    }, 5000);
  }
}

// ゲームの状態を受け取っているか(途中から戻ったときの画面判定に使う)
export const inGame = () => !!state;