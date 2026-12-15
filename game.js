import { TOPICS } from "./topics.js";

// 狭い順。正解位置からの角度のずれがこの範囲内なら得点
export const ZONES = [
  { half: 6,  score: 4 },
  { half: 18, score: 3 },
  { half: 30, score: 2 },
];

// ゾーンが半円からはみ出さないよう 30〜150° から選ぶ
export const randomTarget = () => Math.random() * 180;

// ダイヤルを回した角度(度)から、正解位置を決める
export function targetFromSpin(rotation) {
  return (((rotation % 360) + 360) % 360) / 2;
}

export function calcScore(target, guess) {
  const diff = Math.abs(target - guess);
  const zone = ZONES.find(z => diff <= z.half);
  return zone ? zone.score : 0;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createGame({ mode, teams, totalRounds = 6 }) {
  return {
    mode, totalRounds, round: 0,
    teams: teams.map(t => ({ ...t, score: 0 })),
    topics: shuffle(TOPICS), topicIndex: -1,
    topic: null, team: null, psychic: null, target: null, guess: null,
  };
}

// 次のお題へ進む(シャッフル済みの順に、重ならないように出す)
function nextTopic(game) {
  game.topicIndex = (game.topicIndex + 1) % game.topics.length;
  game.topic = game.topics[game.topicIndex];
}
export const rerollTopic = nextTopic;

// プレイヤーが決めたお題。左右が空欄、または同じなら false
export function setCustomTopic(game, left, right) {
  const l = left.trim(), r = right.trim();
  if (!l || !r || l === r) return false;
  game.topic = [l, r];
  return true;
}

export function startRound(game) {
  const n = game.teams.length;
  game.team = game.teams[game.round % n];
  const k = Math.floor(game.round / n);
  game.psychic = game.team.members[k % game.team.members.length];
  nextTopic(game);
  game.target = randomTarget();
  game.guess = null;
}

export function finishRound(game, guess) {
  game.guess = guess;
  const score = calcScore(game.target, guess);
  game.team.score += score;                               // 得点は手番のチームに入る
  game.round++;
  return score;
}

export function getResult(game) {
  if (game.mode === "coop") {
    return { winner: null, total: game.teams[0].score, max: game.totalRounds * 4 };
  }
  const [a, b] = game.teams;
  return { winner: a.score === b.score ? null : (a.score > b.score ? a : b) };
}

export const isOver = game => game.round >= game.totalRounds;