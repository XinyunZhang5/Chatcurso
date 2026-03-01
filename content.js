const STORAGE_KEY = "captured_prompts_v1";
const MAX_ITEMS = 300;

// -------------------- utils --------------------
function normalizeText(s) {
  return (s || "").replace(/\s+/g, " ").trim();
}

// 英文：20 words；中文（无空格）：20 chars
function makePreview(s, n = 15) {
  const t = normalizeText(s);
  if (!t) return "Untitled";

  if (t.includes(" ")) {
    const words = t.split(" ").filter(Boolean);
    return words.slice(0, n).join(" ");
  }
  return t.slice(0, n);
}

// 从 user message 节点里尽量拿到纯文本（优先 bubble）
function extractUserText(userNode) {
  if (!userNode) return "";
  const bubble = userNode.querySelector(".whitespace-pre-wrap");
  const text = bubble?.innerText || userNode.innerText || userNode.textContent || "";
  return normalizeText(text);
}

// 给 userNode 提取一个稳定一点的标识（ChatGPT 通常有 data-message-id）
function extractMessageId(userNode) {
  return userNode?.getAttribute?.("data-message-id") || "";
}

async function addItemFromUserNode(userNode) {
  const content = extractUserText(userNode);
  if (!content) return;

  const msgId = extractMessageId(userNode);

  const item = {
    id: crypto.randomUUID(),
    title: makePreview(content, 20),
    content,
    ts: Date.now(),
    url: location.href,
    // 用于回跳定位（如果拿得到就更稳）
    msgId
  };

  const data = await chrome.storage.local.get(STORAGE_KEY);
  const list = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];

  // 去重：同内容短时间内只记一次（Observer 有时会重复触发）
  const last = list[0];
  if (last && last.content === item.content && (item.ts - last.ts) < 1500) return;

  // 去重：如果 msgId 一样，也不要重复记
  if (item.msgId && list.some(x => x.msgId === item.msgId)) return;

  list.unshift(item);
  if (list.length > MAX_ITEMS) list.length = MAX_ITEMS;

  await chrome.storage.local.set({ [STORAGE_KEY]: list });
}

// -------------------- capture logic --------------------
// 观察 DOM：只要新增了 data-message-author-role="user" 的节点，就存
function startObserveUserMessages() {
  const seen = new WeakSet();

  const obs = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;

        // 1) node 本身就是 user message
        if (node.matches?.('[data-message-author-role="user"]')) {
          if (seen.has(node)) continue;
          seen.add(node);
          addItemFromUserNode(node);
          continue;
        }

        // 2) node 内包含多个 user message
        const users = node.querySelectorAll?.('[data-message-author-role="user"]');
        if (!users || users.length === 0) continue;

        for (const u of users) {
          if (seen.has(u)) continue;
          seen.add(u);
          addItemFromUserNode(u);
        }
      }
    }
  });

  // 先抓一次当前页面已存在的 user messages（防止刷新后不新增就不记录）
  // 你要不要“只记录新发的”可以把这段删掉；我默认保留，方便第一次打开就有列表
  const existing = document.querySelectorAll('[data-message-author-role="user"]');
  for (const u of existing) {
    // 只抓最近的一小部分，避免第一次进来塞爆（比如最近 30 条）
    // 你想全抓就去掉 slice 限制
  }
  const recent = Array.from(existing).slice(-30);
  recent.forEach(u => {
    if (seen.has(u)) return;
    seen.add(u);
    addItemFromUserNode(u);
  });

  obs.observe(document.body, { childList: true, subtree: true });
}

// -------------------- navigation / highlight --------------------
function highlightNode(node) {
  if (!node) return;
  const origOutline = node.style.outline;
  const origOffset = node.style.outlineOffset;

  node.style.outline = "2px solid #10a37f";
  node.style.outlineOffset = "2px";
  node.style.transition = "outline 0.2s ease";

  setTimeout(() => {
    node.style.outline = origOutline;
    node.style.outlineOffset = origOffset;
  }, 2000);
}

function findUserMessageNodeByMsgId(msgId) {
  if (!msgId) return null;
  return document.querySelector(`[data-message-author-role="user"][data-message-id="${CSS.escape(msgId)}"]`);
}

function findUserMessageNodeByText(content) {
  const target = normalizeText(content);
  if (!target) return null;

  const nodes = document.querySelectorAll('[data-message-author-role="user"]');

  // 简单匹配：包含关系优先，其次相似度（长度覆盖率）
  let best = null;
  let bestScore = 0;

  const scoreFn = (a, b) => {
    const longer = a.length >= b.length ? a : b;
    const shorter = a.length >= b.length ? b : a;
    if (!longer.length) return 1;
    if (longer.includes(shorter)) return shorter.length / longer.length;
    return 0;
  };

  for (const n of nodes) {
    const text = extractUserText(n);
    if (!text) continue;

    if (text.includes(target) || target.includes(text)) {
      const s = scoreFn(text, target);
      if (s > bestScore) { bestScore = s; best = n; }
      continue;
    }

    const s = scoreFn(text, target);
    if (s > 0.75 && s > bestScore) { bestScore = s; best = n; }
  }

  return best;
}

function scrollToUserMessage({ msgId, content }) {
  let node = null;

  if (msgId) node = findUserMessageNodeByMsgId(msgId);
  if (!node && content) node = findUserMessageNodeByText(content);

  if (!node) return false;

  node.scrollIntoView({ behavior: "smooth", block: "start" });
  highlightNode(node);
  return true;
}




function scrollToConversationTop() {
  // 先把页面滚到最顶部（兜底）
  window.scrollTo({ top: 0, behavior: "smooth" });

  // 再尝试更精准：滚到第一个 turn（更像“回到这段 chat 的开头”）
  const firstTurn =
    document.querySelector('[data-testid^="conversation-turn-"]') ||
    document.querySelector('[data-message-author-role="user"]');

  if (firstTurn) {
    firstTurn.scrollIntoView({ behavior: "smooth", block: "start" });
    return true;
  }
  return true; // 顶部滚动已执行
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "navigateToPrompt") {
    const ok = scrollToUserMessage({ msgId: request.msgId, content: request.content });
    sendResponse({ success: ok });
    return true;
  }

  if (request.action === "navigateToPrompt") {
    const ok = scrollToConversationTop();
    sendResponse({ success: ok });
    return true;
  }

  return false;
});

// -------------------- init --------------------
console.log("[Chatcurso] injected:", location.href);
startObserveUserMessages();