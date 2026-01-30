const STORAGE_KEY = "captured_prompts_v1";
const MAX_ITEMS = 300;

function normalizeText(s) {
  return (s || "").replace(/\s+/g, " ").trim();
}

function makeTitle(s) {
  const t = normalizeText(s);
  return t.slice(0, 40) || "Untitled";
}

function findComposerRoot() {
  // ChatGPT 输入区常见为 contenteditable
  const ce = document.querySelector('[contenteditable="true"]');
  if (ce) return ce;

  // 兜底：textarea
  const ta = document.querySelector("textarea");
  if (ta) return ta;

  return null;
}

function readComposerText() {
  const root = findComposerRoot();
  if (!root) return "";

  if (root.tagName === "TEXTAREA") return root.value || "";
  return root.innerText || "";
}

async function addPrompt(raw) {
  const content = normalizeText(raw);
  if (!content) return;

  const item = {
    id: crypto.randomUUID(),
    title: makeTitle(content),
    content,
    ts: Date.now(),
    url: location.href
  };

  const data = await chrome.storage.local.get(STORAGE_KEY);
  const list = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];

  list.unshift(item);
  if (list.length > MAX_ITEMS) list.length = MAX_ITEMS;

  await chrome.storage.local.set({ [STORAGE_KEY]: list });
}

// 只认“真正的发送按钮”
// 1) aria-label 含 send / 发送
// 2) data-testid 含 send
// 3) button[type=submit] 且位于输入框附近
function isSendButton(btn) {
  if (!btn) return false;
  if (btn.disabled) return false;

  // 精确命中 ChatGPT Send 按钮
  if (btn.getAttribute("data-testid") === "send-button") return true;
  if (btn.id === "composer-submit-button") return true;

  return false;
}


function isNearComposer(btn) {
  const root = findComposerRoot();
  if (!root) return false;

  const form = btn.closest("form");
  return !!(form && form.contains(root));
}


// 防止一次点击导致重复写入（某些情况下 click + 内部 handler 会触发多次）
let lastCapture = { ts: 0, content: "" };

function shouldDedup(content) {
  const t = Date.now();
  if (t - lastCapture.ts < 800 && content === lastCapture.content) return true;
  lastCapture = { ts: t, content };
  return false;
}

function hookSendButtonClickOnly() {
  document.addEventListener(
    "click",
    (e) => {
      const btn = e.target?.closest?.("button");
      if (!btn) return;

      if (!isSendButton(btn)) return;
      console.log("[CaptureExt] send clicked", btn.id, btn.getAttribute("data-testid"));

      if (!isNearComposer(btn)) return;

      const text = readComposerText();
      console.log("[CaptureExt] captured text", JSON.stringify(readComposerText()));

      const content = normalizeText(text);
      if (!content) return;
      if (shouldDedup(content)) return;

      // 用 setTimeout(0) 把写入放到点击事件尾部，避免与页面内部处理抢时序
      setTimeout(() => addPrompt(content), 0);
    },
    true
  );
}

console.log("[CaptureExt] injected:", location.href);
hookSendButtonClickOnly();
