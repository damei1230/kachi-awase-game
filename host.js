import { createGame, startRound, finishRound, isOver,
         rerollTopic, setCustomTopic, targetFromSpin } from "./game.js";
import { send, on, getMyId } from "./online.js";

let game = null;
let phase = "spin";   // spin → spinning → view → clue → guess → reveal → (over)
let roundNo = 1;
let rotation = 0;
let lastScore = 0;
let names = {};
let timer = null;
let overReason = "";
let notice = "";
let known = new Set();       // 前回の時点で部屋にいた人
const leaveTimers = {};      // 抜けた人ごとの、猶予のタイマー
const GRACE_MS = 10000;
let localState = () => {};    // ホスト自身の画面へ渡す
let localSecret = () => {};

export const onHostState = fn => { localState = fn; };
export const onHostSecret = fn => { localSecret = fn; };

// 全員に見せてよい状態だけを配る(正解位置は reveal のときだけ入る)
function broadcast() {
  const s = {
    hostId: getMyId(),
    mode: game.mode, phase, round: roundNo, totalRounds: game.totalRounds,
    teams: game.teams.map(t => ({ name: t.name, members: t.members, score: t.score })),
    teamIndex: game.teams.indexOf(game.team),
    psychicId: game.psychic, topic: game.topic, names, rotation,
    reason: overReason, notice,
    reveal: phase === "reveal"
      ? { target: game.target, guess: game.guess, score: lastScore } : null,
  };
  send("state", s);
  localState(s);
}

// 正解位置は、出題者の端末にだけ宛てて送る
function sendSecret() {
  if (game.psychic === getMyId()) localSecret(game.target);
  else send("secret", { to: game.psychic, target: game.target });
}

function doSpin() {
    notice = "";
  clearTimeout(timer);
  rotation = 1080 + Math.random() * 360;
  game.target = targetFromSpin(rotation);
  phase = "spinning";
  broadcast();
  timer = setTimeout(() => {
    phase = "view";
    sendSecret();
    broadcast();
  }, 2700);
}

function nextRound() {
    notice = "";
  if (isOver(game)) { phase = "over"; broadcast(); return; }
  startRound(game);
  roundNo = game.round + 1;
  phase = "spin";
  broadcast();
}

// やり直し:出題者が抜けたラウンドを、別のお題・別の出題者でやり直す
function restartRound() {
  clearTimeout(timer);
  startRound(game);                 // ラウンド数は増えない
  roundNo = game.round + 1;
  phase = "spin";
  broadcast();
}

// 猶予をすぎた人を、チームから外す
function removePlayer(id) {
  delete leaveTimers[id];
  if (!game || phase === "over") return;
  const wasPsychic = id === game.psychic;
  const name = names[id] ?? "誰か";
  for (const t of game.teams) t.members = t.members.filter(m => m !== id);

  if (game.teams.some(t => t.members.length < 2)) {
    overReason = "人数が足りなくなったため、ゲームを終了しました";
    phase = "over";
    broadcast();
  } else if (wasPsychic && phase !== "reveal") {
    notice = `出題者の ${name} さんが抜けたため、このラウンドをやり直します。`;
    restartRound();
  } else {
    broadcast();
  }
}

// 部屋の参加者が変わるたびに呼ぶ(ロビー側から)
export function syncMembers(list) {
  if (!game) return;
  const present = new Set(list.map(m => m.id));

  for (const t of game.teams) {
    for (const id of t.members) {
      if (!present.has(id) && !leaveTimers[id]) {
        leaveTimers[id] = setTimeout(() => removePlayer(id), GRACE_MS);
      }
    }
  }
  for (const id of Object.keys(leaveTimers)) {      // 戻ってきた人は、猶予を止める
    if (present.has(id)) { clearTimeout(leaveTimers[id]); delete leaveTimers[id]; }
  }

  // 新しく入った人(戻ってきた人・途中から来た人)に、いまの状態を送る
  const arrived = list.filter(m => !known.has(m.id));
  known = present;
  if (arrived.length) {
    if (arrived.some(m => m.id === game.psychic) && phase !== "spin" && phase !== "reveal") sendSecret();
    broadcast();
  }
}

// 各端末からの「操作の依頼」。権限があるかを確認してから反映する
export function hostAction(a) {
  if (!game) return;
  const isPsychic = a.from === game.psychic;
  const isGuesser = game.team.members.includes(a.from) && !isPsychic;

  if (a.type === "spin" && phase === "spin" && isPsychic) {
    doSpin();
  } else if (a.type === "topic-next" && phase === "spin" && isPsychic) {
    rerollTopic(game);
    broadcast();
  } else if (a.type === "topic-custom" && phase === "spin" && isPsychic) {
    if (setCustomTopic(game, String(a.left ?? ""), String(a.right ?? ""))) broadcast();
  } else if (a.type === "hide" && phase === "view" && isPsychic) {
    phase = "clue";
    broadcast();
  } else if (a.type === "clue-done" && phase === "clue" && isPsychic) {
    phase = "guess";
    broadcast();
  } else if (a.type === "submit" && phase === "guess" && isGuesser) {
    const deg = Number.isFinite(a.deg) ? Math.min(180, Math.max(0, a.deg)) : 90;
    lastScore = finishRound(game, deg);
    phase = "reveal";
    broadcast();
  } else if (a.type === "next" && phase === "reveal" && a.from === getMyId()) {
    nextRound();                                   // 進めるのはホストだけ
  }
}
on("action", hostAction);

// ロビーの参加者から、チームを作ってゲームを始める
export function startHostGame({ mode, rounds, members }) {
  const ids = members.map(m => m.id);
  names = Object.fromEntries(members.map(m => [m.id, m.name]));
  const teams = mode === "coop"
    ? [{ name: "みんな", members: ids }]
    : [{ name: "チームA", members: ids.filter((_, i) => i % 2 === 0) },
       { name: "チームB", members: ids.filter((_, i) => i % 2 === 1) }];
  overReason = "";
  notice = "";
  known = new Set(ids);
  game = createGame({ mode, teams, totalRounds: rounds });
  startRound(game);
  roundNo = 1;
  phase = "spin";
  broadcast();
}

export function resetHost() {
  clearTimeout(timer);
  Object.values(leaveTimers).forEach(clearTimeout);
  for (const k of Object.keys(leaveTimers)) delete leaveTimers[k];
  game = null;
}