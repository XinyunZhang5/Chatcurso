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

// 查找包含特定文本的对话框并滚动到它
function findAndScrollToPrompt(content) {
  if (!content) return false;
  
  const normalizedContent = normalizeText(content);
  if (!normalizedContent) return false;
  
  // 计算相似度的辅助函数
  function calculateSimilarity(text1, text2) {
    const longer = text1.length > text2.length ? text1 : text2;
    const shorter = text1.length > text2.length ? text2 : text1;
    if (longer.length === 0) return 1.0;
    // 简单的包含度计算
    if (longer.includes(shorter)) {
      return shorter.length / longer.length;
    }
    return 0;
  }
  
  let bestMatch = null;
  let bestScore = 0;
  
  // 方法1: 优先查找用户消息（最准确）
  const userMessages = document.querySelectorAll('[data-message-author-role="user"]');
  for (const msg of userMessages) {
    const text = normalizeText(msg.innerText || msg.textContent || '');
    if (text.length === 0) continue;
    
    const similarity = calculateSimilarity(normalizedContent, text);
    // 如果完全匹配或高度相似
    if (similarity > 0.7 || text.includes(normalizedContent) || normalizedContent.includes(text)) {
      if (similarity > bestScore) {
        bestScore = similarity;
        bestMatch = msg;
      }
    }
  }
  
  // 方法2: 如果没找到用户消息，查找所有可能包含文本的元素
  if (!bestMatch) {
    // 查找包含完整文本或大部分文本的元素
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null,
      false
    );
    
    let node;
    while (node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent) continue;
      
      const text = normalizeText(parent.innerText || parent.textContent || '');
      if (text.length === 0) continue;
      
      const similarity = calculateSimilarity(normalizedContent, text);
      if (similarity > 0.6 || text.includes(normalizedContent)) {
        // 向上查找对话框容器
        const container = parent.closest('[data-message-author-role="user"]') ||
                         parent.closest('[class*="group"]') ||
                         parent.closest('[class*="Message"]') ||
                         parent;
        
        if (container && similarity > bestScore) {
          bestScore = similarity;
          bestMatch = container;
        }
      }
    }
  }
  
  if (bestMatch) {
    // 滚动到目标元素
    bestMatch.scrollIntoView({ behavior: 'smooth', block: 'center' });
    
    // 高亮显示
    const originalOutline = bestMatch.style.outline;
    const originalOutlineOffset = bestMatch.style.outlineOffset;
    bestMatch.style.outline = '2px solid #10a37f';
    bestMatch.style.outlineOffset = '2px';
    bestMatch.style.transition = 'outline 0.3s ease';
    
    setTimeout(() => {
      bestMatch.style.outline = originalOutline;
      bestMatch.style.outlineOffset = originalOutlineOffset;
    }, 2000);
    
    return true;
  }
  
  return false;
}

// 监听来自侧边栏的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "navigateToPrompt") {
    const found = findAndScrollToPrompt(request.content);
    sendResponse({ success: found });
  }
  return true; // 保持消息通道开放
});

console.log("[CaptureExt] injected:", location.href);
hookSendButtonClickOnly();
