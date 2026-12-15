const MIN_MEMBERS = 2, MAX_MEMBERS = 8;
const ROUNDS = { coop: [3, 5, 7, 10], team: [4, 6, 8, 10] }; // 対戦型は偶数
const TEAM_NAMES = ["チームA", "チームB"];

const state = { mode: "coop", groups: [["", ""]] }; // groups[チーム][人] = 名前

const groupsEl = document.getElementById("groups");
const roundsEl = document.getElementById("rounds");
const errorEl = document.getElementById("setupError");
const modeBtns = document.querySelectorAll(".mode");

const esc = s => s.replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// 空欄のときに使う名前(全チーム通しの番号)
const defaultName = (g, i) => {
  const before = state.groups.slice(0, g).reduce((n, m) => n + m.length, 0);
  return `プレイヤー${before + i + 1}`;
};

function renderRounds() {
  const current = Number(roundsEl.value);
  const opts = ROUNDS[state.mode];
  roundsEl.innerHTML = opts.map(n => `<option value="${n}">${n}ラウンド</option>`).join("");
  roundsEl.value = opts.includes(current) ? current : opts[1];
}

function render() {
  const isTeam = state.mode === "team";
  groupsEl.innerHTML = state.groups.map((members, g) => `
    <div class="group">
      ${isTeam ? `<h3>${TEAM_NAMES[g]}</h3>` : ""}
      ${members.map((name, i) => `
        <div class="row">
          <input type="text" maxlength="10" value="${esc(name)}"
                 placeholder="${defaultName(g, i)}" data-g="${g}" data-i="${i}"
                 aria-label="${isTeam ? TEAM_NAMES[g] : "参加者"}の${i + 1}人目">
          ${members.length > MIN_MEMBERS
            ? `<button type="button" class="icon" data-remove data-g="${g}" data-i="${i}" aria-label="削除">×</button>`
            : ""}
        </div>`).join("")}
      ${members.length < MAX_MEMBERS
        ? `<button type="button" class="add" data-add data-g="${g}">＋ 追加</button>` : ""}
    </div>`).join("");

  modeBtns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode)));
  renderRounds();
}

function setMode(mode) {
  if (mode === state.mode) return;
  const all = state.groups.flat();
  if (mode === "team") {
    const half = Math.max(MIN_MEMBERS, Math.ceil(all.length / 2));
    const a = all.slice(0, half), b = all.slice(half);
    while (b.length < MIN_MEMBERS) b.push("");
    state.groups = [a, b];
  } else {
    state.groups = [all.slice(0, MAX_MEMBERS)];
  }
  state.mode = mode;
  render();
}

// ---- 入力まわりのイベント(描き直しても効くよう、親要素でまとめて受ける) ----
groupsEl.addEventListener("input", e => {
  const { g, i } = e.target.dataset;
  if (g !== undefined) state.groups[g][i] = e.target.value;
});
groupsEl.addEventListener("click", e => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const g = Number(btn.dataset.g);
  if ("add" in btn.dataset) {
    state.groups[g].push("");
    render();
    const inputs = groupsEl.querySelectorAll(`input[data-g="${g}"]`);
    inputs[inputs.length - 1].focus();
  } else if ("remove" in btn.dataset) {
    state.groups[g].splice(Number(btn.dataset.i), 1);
    render();
  }
});
modeBtns.forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));

// ---- 設定を、ゲームが受け取れる形にまとめる ----
function buildConfig() {
  const names = state.groups.map((ms, g) => ms.map((n, i) => n.trim() || defaultName(g, i)));
  const flat = names.flat();
  if (new Set(flat).size !== flat.length) {
    errorEl.textContent = "同じ名前の人がいます。名前を変えてください";
    return null;
  }
  errorEl.textContent = "";
  const teams = state.mode === "coop"
    ? [{ name: "みんな", members: names[0] }]
    : names.map((members, g) => ({ name: TEAM_NAMES[g], members }));
  return { mode: state.mode, teams, totalRounds: Number(roundsEl.value) };
}

export function initSetup({ onStart, onBack }) {
  document.getElementById("setupStart").addEventListener("click", () => {
    const config = buildConfig();
    if (config) onStart(config);
  });
  document.getElementById("setupBack").addEventListener("click", onBack);
}

render();