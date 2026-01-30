# Chatcurso

Chatcurso is a Chrome extension that automatically records **every prompt you send to ChatGPT** and displays them in a collapsible list inside the Chrome Side Panel.

All data is stored locally in your browser. No backend, no accounts, no network requests.

---

## Features

- **Send-button–only capture**
  - A new entry is created **only when the Send button is clicked**
  - Enter / Shift+Enter / auto-submit are ignored
- **Chrome Side Panel UI**
  - Persistent sidebar next to ChatGPT
  - Does not interfere with the main page
- **Collapsible entries**
  - Default view shows a short title (preview)
  - Click the arrow to expand and view full prompt content
  - Click again to collapse
- **Local-first storage**
  - Uses `chrome.storage.local`
  - Data never leaves your browser
- **Live updates**
  - Sidebar updates immediately after each Send
- **Manual controls**
  - Refresh list
  - Clear all records

---

## How It Works

1. A content script is injected into `chatgpt.com`
2. The extension listens specifically for clicks on ChatGPT’s **Send button**
3. When clicked, the current input text is captured
4. The prompt is saved to `chrome.storage.local`
5. The Side Panel listens for storage changes and re-renders the list

Everything runs entirely on the client side.

---

## Installation (Development Mode)

1. Clone the repository

```bash
git clone https://github.com/your-username/Chatcurso.git
cd Chatcurso
```

2. Open Chrome Extensions

```
chrome://extensions/
```

3. Enable **Developer mode** (top right)

4. Click **Load unpacked** and select the project folder

5. Open ChatGPT at `https://chatgpt.com`

6. Click the extension icon to open the side panel

---

## Usage

1. Type a prompt into ChatGPT
2. Click **Send**
3. A new entry appears in the side panel
4. Click the arrow to expand and view the full prompt
5. Use **Clear** to remove all entries

---

## Data Format

Prompts are stored as an array in `chrome.storage.local`:

```js
{
  captured_prompts_v1: [
    {
      id: string,
      title: string,
      content: string,
      ts: number,
      url: string
    }
  ]
}
```

---

## Permissions

Chatcurso uses the following Chrome extension permissions:

- `storage` — store prompt records locally
- `sidePanel` — display the sidebar UI
- `host_permissions (chatgpt.com)` — inject content script

---

## Limitations

- Currently supports ChatGPT web only
- Each Send action creates a new entry (no conversation grouping yet)
- UI is intentionally minimal

---

## Roadmap

- Conversation / folder grouping
- Search and filtering
- Pin / star important prompts
- Export to Markdown or JSON
- Optional auto-generated titles

---

## License

MIT License
