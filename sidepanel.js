const STORAGE_KEY = "captured_prompts_v1";

const $ = (id) => document.getElementById(id);

let state = {
  items: [],
  activeId: null
};

async function loadItems() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const items = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
  state.items = items;
  if (!state.activeId && items.length) state.activeId = items[0].id;
}

async function clearItems() {
  await chrome.storage.local.set({ [STORAGE_KEY]: [] });
  state.items = [];
  state.activeId = null;
}

function render() {
  const list = $("list");
  list.innerHTML = "";

  for (const it of state.items) {
    const div = document.createElement("div");
    div.className = "item" + (it.id === state.activeId ? " active" : "");
    div.textContent = it.title || "Untitled";
    div.onclick = () => {
      state.activeId = it.id;
      render();
    };
    list.appendChild(div);

    if (it.id === state.activeId) {
      const detail = document.createElement("div");
      detail.className = "detail";
      detail.textContent = it.content || "";
      list.appendChild(detail);
    }
  }
}

async function refresh() {
  await loadItems();
  render();
}

async function init() {
  $("refreshBtn").onclick = refresh;
  $("clearBtn").onclick = async () => {
    await clearItems();
    render();
  };

  await refresh();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (!changes[STORAGE_KEY]) return;
    refresh();
  });
}

init();
