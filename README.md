<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/banner-dark.svg">
  <img src="docs/banner-light.svg" alt="Chatcurso: every prompt you send to ChatGPT, kept in a side panel. Fully local." width="100%">
</picture>

<div align="center">

![Chrome](https://img.shields.io/badge/Chrome-Manifest_V3-14171A?style=flat-square&logo=googlechrome&logoColor=white)
![Local only](https://img.shields.io/badge/storage-local_only-0E9384?style=flat-square)
![No backend](https://img.shields.io/badge/network_calls-zero-14171A?style=flat-square)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-14171A?style=flat-square&logo=javascript&logoColor=white)
![MIT](https://img.shields.io/badge/License-MIT-14171A?style=flat-square)

</div>

You write a good prompt, get your answer, and three days later cannot find it again. Chatcurso keeps
every prompt you send to ChatGPT in the Chrome side panel, next to the conversation, as a collapsible
list you can scan and expand. Nothing is uploaded: there is no backend, no account, and the extension
makes no network requests at all. Everything lives in `chrome.storage.local`, on your machine.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/flow-dark.svg">
  <img src="docs/flow-light.svg" alt="You hit Send, the content script captures it, it is stored locally, you browse it in the side panel" width="100%">
</picture>

Capture is deliberately tied to the **Send button click only**. Enter, Shift+Enter and auto-submit are
ignored, so retries and half-typed drafts do not pollute the list. The side panel subscribes to
storage changes, so a new entry appears the moment you send.

## Screenshots

<!-- SCREENSHOT SLOTS. Drop your own PNGs into docs/screenshots/ and swap each src below.
     panel.png      the side panel next to a ChatGPT conversation, several entries collapsed
     expanded.png   one entry expanded to its full prompt text -->

| Side panel | An entry expanded |
| :---: | :---: |
| <img src="https://placehold.co/960x600/F2F4F2/14171A/png?text=Side+panel" alt="The side panel beside a ChatGPT conversation" width="100%"> | <img src="https://placehold.co/960x600/F2F4F2/14171A/png?text=Expanded+entry" alt="One captured prompt expanded in full" width="100%"> |

## What it does

| | |
| --- | --- |
| **Send-button capture** | A new entry is created only when the Send button is clicked |
| **Persistent side panel** | Sits beside ChatGPT without touching the page layout |
| **Collapsible entries** | A short title by default, click the arrow for the full prompt |
| **Local-first storage** | `chrome.storage.local`, nothing leaves the browser |
| **Live updates** | The list re-renders as soon as a prompt is stored |
| **Manual controls** | Refresh the list, or clear every record |

## Install

Not on the Chrome Web Store yet, so load it unpacked:

```bash
git clone https://github.com/XinyunZhang5/Chatcurso.git
```

1. Open `chrome://extensions/`
2. Turn on **Developer mode**, top right
3. Click **Load unpacked** and pick the cloned folder
4. Open [chatgpt.com](https://chatgpt.com) and click the extension icon to reveal the side panel

## Under the hood

A content script is injected into `chatgpt.com` and listens for clicks on the Send button. On click it
reads the current input text, writes a record to `chrome.storage.local`, and the side panel, which is
listening for storage changes, re-renders. That is the whole thing, entirely client side.

Records are stored as one array:

```js
{
  captured_prompts_v1: [
    { id: string, title: string, content: string, ts: number, url: string }
  ]
}
```

Three permissions, no more: `storage` for the records, `sidePanel` for the UI, and
`host_permissions` on `chatgpt.com` so the content script can run there.

## Limits

- ChatGPT web only.
- Every Send creates its own entry. Prompts are not yet grouped by conversation.
- The UI is deliberately minimal.

## Roadmap

Conversation and folder grouping, search and filtering, pinning the prompts worth keeping, export to
Markdown or JSON, and auto-generated titles.

## License

MIT
