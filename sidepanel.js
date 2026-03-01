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
    const isActive = it.id === state.activeId;

    const itemContainer = document.createElement("div");
    itemContainer.className = "item-container"; // 你已有 css 可继续用

    const row = document.createElement("div");
    row.className = "item" + (isActive ? " active" : "");

    // 左侧：title（20 words/20 chars）
    const titleSpan = document.createElement("div");
    titleSpan.className = "item-title";
    titleSpan.textContent = it.title || "Untitled";
    titleSpan.title = it.content || "";

    // 点击 title：跳转 + 高亮
    titleSpan.onclick = async (e) => {
      e.stopPropagation();
      await navigateToPrompt(it);
    };

    // 右侧：展开按钮
    const expandBtn = document.createElement("button");
    expandBtn.className = "expand-btn" + (isActive ? " expanded" : "");
    expandBtn.textContent = isActive ? "▼" : "▶";
    expandBtn.onclick = (e) => {
      e.stopPropagation();
      state.activeId = isActive ? null : it.id;
      render();
    };

    row.appendChild(titleSpan);
    row.appendChild(expandBtn);
    itemContainer.appendChild(row);

    // 展开：显示完整内容
    if (isActive) {
      const detail = document.createElement("div");
      detail.className = "detail";
      detail.textContent = it.content || "";
      itemContainer.appendChild(detail);
    }

    list.appendChild(itemContainer);
  }
}

async function navigateToPrompt(item) {
  const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!active?.id) return;

  // 只对当前 chatgpt tab 生效
  if (!active.url || !active.url.startsWith("https://chatgpt.com/")) return;

  chrome.tabs.sendMessage(active.id, {
    action: "navigateToPrompt",
    msgId: item.msgId || "",
    content: item.content || ""
  }).catch(err => console.error("[SidePanel] sendMessage failed:", err));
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