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
    itemContainer.className = "item-container";
    
    const div = document.createElement("div");
    div.className = "item" + (isActive ? " active" : "");
    
    const titleSpan = document.createElement("span");
    titleSpan.className = "item-title";
    titleSpan.textContent = it.title || "Untitled";
    titleSpan.onclick = async (e) => {
      e.stopPropagation();
      // 导航到ChatGPT页面并定位到对应的问题
      await navigateToPrompt(it);
    };
    
    const expandBtn = document.createElement("span");
    expandBtn.className = "expand-btn" + (isActive ? " expanded" : "");
    expandBtn.innerHTML = isActive ? "▼" : "▶";
    expandBtn.onclick = (e) => {
      e.stopPropagation();
      // 切换展开/收起状态
      state.activeId = isActive ? null : it.id;
      render();
    };
    
    div.appendChild(titleSpan);
    div.appendChild(expandBtn);
    itemContainer.appendChild(div);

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
  if (!item.url) return;
  
  try {
    // 查找或创建ChatGPT标签页
    const tabs = await chrome.tabs.query({ url: "https://chatgpt.com/*" });
    let targetTab;
    let isNewTab = false;
    
    if (tabs.length > 0) {
      // 使用第一个ChatGPT标签页
      targetTab = tabs[0];
      // 如果URL不同，需要更新
      if (targetTab.url !== item.url) {
        await chrome.tabs.update(targetTab.id, { url: item.url });
      } else {
        // 如果已经在正确的URL，直接激活
        await chrome.tabs.update(targetTab.id, { active: true });
      }
    } else {
      // 如果没有ChatGPT标签页，创建新的
      targetTab = await chrome.tabs.create({ url: item.url, active: true });
      isNewTab = true;
    }
    
    // 等待页面加载后，发送消息给content script来定位对话框
    const listener = (tabId, changeInfo) => {
      if (tabId === targetTab.id && changeInfo.status === "complete") {
        chrome.tabs.onUpdated.removeListener(listener);
        // 延迟一下确保页面完全加载，特别是ChatGPT需要时间渲染对话框
        setTimeout(() => {
          chrome.tabs.sendMessage(targetTab.id, {
            action: "navigateToPrompt",
            content: item.content
          }).catch(err => {
            console.log("[SidePanel] Failed to send message:", err);
            // 如果发送失败，可能是content script还没准备好，再试一次
            setTimeout(() => {
              chrome.tabs.sendMessage(targetTab.id, {
                action: "navigateToPrompt",
                content: item.content
              }).catch(() => {});
            }, 1000);
          });
        }, isNewTab ? 2000 : 1000);
      }
    };
    
    chrome.tabs.onUpdated.addListener(listener);
    
    // 如果标签页已经加载完成，立即尝试发送消息
    if (targetTab.status === "complete" && !isNewTab) {
      setTimeout(() => {
        chrome.tabs.sendMessage(targetTab.id, {
          action: "navigateToPrompt",
          content: item.content
        }).catch(() => {
          // 如果失败，等待onUpdated事件
        });
      }, 500);
    }
  } catch (error) {
    console.error("[SidePanel] Failed to navigate:", error);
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
