import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://jbrgwonvittpwvyhrztu.supabase.co";
const SUPABASE_KEY = "sb_publishable_bmukQvIkvQMdHewD1tiazg_TxYZGVy3";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function loadId() {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(8)),
    b => b.toString(16).padStart(2, "0")).join("");
  try {
    let id = sessionStorage.getItem("wl-id");
    if (!id) { id = make(); sessionStorage.setItem("wl-id", id); }
    return id;
  } catch { return make(); }
}
const myId = loadId();
let channel = null;
let hostFlag = false;
let myName = "";
let settled = false;   // 入室直後の不安定な間は、ホスト交代の判定をしない
const handlers = {};

export const amHost = () => hostFlag;
export const on = (event, fn) => { handlers[event] = fn; };
export function send(event, payload) {
  if (channel) channel.send({ type: "broadcast", event, payload });
}
export const getMembers = () => (channel ? membersFromState() : []);

let onMembers = () => {};

export const getMyId = () => myId;

// 6桁のランダムな部屋番号
export function makeRoomCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, "0");
}

// いま部屋にいる人の一覧(入った順)
function membersFromState() {
  return Object.entries(channel.presenceState())
    .map(([id, metas]) => ({ id, ...metas[0] }))
    .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
}

// ホストがいなくなったら、入った順で先頭の人が新しいホストになる
function ensureHost(list) {
  if (!settled || list.length === 0 || list.some(m => m.isHost)) return;
  if (list[0].id !== myId) return;
  hostFlag = true;
  channel.track({ name: myName, isHost: true, joinedAt: list[0].joinedAt });
}

async function connect(code, name, isHost) {
  hostFlag = isHost;
  myName = name;
  settled = false;
  channel = supabase.channel(`wl-room-${code}`, { config: { presence: { key: myId } } });
  channel.on("presence", { event: "sync" }, () => {
    const list = membersFromState();
    ensureHost(list);
    onMembers(list);
  });  
  channel.on("broadcast", { event: "*" }, ({ event, payload }) => handlers[event]?.(payload));
  await new Promise((resolve, reject) => {
    channel.subscribe(status => {
      if (status === "SUBSCRIBED") resolve();
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(new Error(status));
    });
  });
  await channel.track({ name, isHost, joinedAt: Date.now() });   // 自分を参加者として登録
}

export async function createRoom(name, onChange) {
  onMembers = onChange;
  const code = makeRoomCode();
  await connect(code, name, true);
  settled = true;
  return code;
}

// 部屋が見つかれば true。ほかの参加者が誰もいなければ「存在しない部屋」とみなして抜ける
export async function joinRoom(code, name, onChange) {
  onMembers = onChange;
  await connect(code, name, false);
  await new Promise(r => setTimeout(r, 800));   // 既存メンバーの情報が届くのを待つ
  if (!membersFromState().some(m => m.id !== myId)) {
    await leaveRoom();
    return false;
  }
  settled = true;
  return true;
}

export async function leaveRoom() {
  if (!channel) return;
  await supabase.removeChannel(channel);
  channel = null;
}