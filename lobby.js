import { createRoom, joinRoom, leaveRoom, getMyId, amHost } from "./online.js";
import { startHostGame, resetHost, syncMembers } from "./host.js";
import { initOnlinePlay, resetOnlinePlay, checkHost, inGame } from "./online-play.js";

const $ = id => document.getElementById(id);
const nameEl = $("onlineName"), codeEl = $("roomCode"), errorEl = $("onlineError");
const createBtn = $("createRoom"), joinBtn = $("joinRoom");
const codeLabel = $("lobbyCode"), listEl = $("memberList"), noteEl = $("lobbyNote");
const hostControls = $("hostControls"), guestWait = $("guestWait"), lobbyError = $("lobbyError");

let members = [];
let goScreen = () => {};
const LAST = "wl-last-room";
const savedRoom = () => { try { return JSON.parse(sessionStorage.getItem(LAST)); } catch { return null; } };
const saveRoom = (code, name) => { try { sessionStorage.setItem(LAST, JSON.stringify({ code, name })); } catch {} };
const clearRoom = () => { try { sessionStorage.removeItem(LAST); } catch {} };
const rejoinBtn = $("rejoin");

function showRejoin() {
  const s = savedRoom();
  rejoinBtn.hidden = !s;
  if (s) rejoinBtn.textContent = `前の部屋(${s.code})に戻る`;
}
const noticeEl = $("lobbyNotice");

// 参加者一覧が変わるたびに、通信側から呼ばれる
function renderMembers(list) {
  members = list;
  listEl.replaceChildren(...list.map(m => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = m.name + (m.id === getMyId() ? "(あなた)" : "");
    li.append(name);
    if (m.isHost) {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = "ホスト";
      li.append(badge);
    }
    return li;
  }));
  noteEl.textContent = `${list.length}人が参加中`;
  hostControls.hidden = !amHost();     // 開始できるのはホストだけ
  guestWait.hidden = amHost();

    // ゲーム中にホストが抜けたら、ゲームを終えてロビーに戻る
  checkHost(list, () => {
    resetHost();
    noticeEl.textContent = "ホストが退出したため、ゲームを終了しました";
    goScreen("lobby");
  });
  syncMembers(list);     // ゲーム中に抜けた・戻った人の処理(ホストだけが動く)
}

function getName() {
  const name = nameEl.value.trim();
  if (!name) {
    errorEl.textContent = "名前を入力してください";
    nameEl.focus();
    return null;
  }
  return name;
}

export function initOnline({ showScreen, goTitle }) {
  goScreen = showScreen;
  const busy = v => { createBtn.disabled = v; joinBtn.disabled = v; rejoinBtn.disabled = v; };
  const failed = e => {
    console.error(e);
    errorEl.textContent = "接続できませんでした。通信状況とSupabaseの設定を確認してください";
  };

  initOnlinePlay({
    showScreen,
    onExit: async () => {
      await leaveRoom();
      resetHost();
      resetOnlinePlay();
      clearRoom();
      showRejoin();
      goTitle();
    },
  });

  async function tryJoin(code, name) {
    errorEl.textContent = "";
    busy(true);
    try {
      if (await joinRoom(code, name, renderMembers)) {
        saveRoom(code, name);
        codeLabel.textContent = code;
        if (!inGame()) showScreen("lobby");   // ゲームの状態が先に届いていたら、ゲーム画面のまま
      } else {
        clearRoom();
        showRejoin();
        errorEl.textContent = "その番号の部屋が見つかりません";
      }
    } catch (e) { failed(e); }
    busy(false);
  }

  createBtn.addEventListener("click", async () => {
    const name = getName();
    if (!name) return;
    errorEl.textContent = "";
    busy(true);
    try {
      const code = await createRoom(name, renderMembers);
      saveRoom(code, name);
      codeLabel.textContent = code;
      showScreen("lobby");
    } catch (e) { failed(e); }
    busy(false);
  });

  joinBtn.addEventListener("click", () => {
    const name = getName();
    if (!name) return;
    const code = codeEl.value.trim();
    if (!/^\d{6}$/.test(code)) {
      errorEl.textContent = "番号は6桁の数字で入力してください";
      return;
    }
    tryJoin(code, name);
  });

  rejoinBtn.addEventListener("click", () => {
    const s = savedRoom();
    if (!s) return;
    nameEl.value = s.name;
    tryJoin(s.code, s.name);
  });

  $("lobbyStart").addEventListener("click", () => {
    const mode = $("lobbyMode").value;
    const need = mode === "team" ? 4 : 2;
    if (members.length < need) {
      lobbyError.textContent = `${need}人以上で始められます(いま${members.length}人)`;
      return;
    }
    lobbyError.textContent = "";
    noticeEl.textContent = "";
    startHostGame({ mode, rounds: Number($("lobbyRounds").value), members });
  });

  $("onlineBack").addEventListener("click", () => showScreen("title"));
  $("lobbyLeave").addEventListener("click", async () => {
    await leaveRoom();
    clearRoom();
    showRejoin();
    showScreen("online");
  });

  showRejoin();
}