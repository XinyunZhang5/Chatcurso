<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/banner-dark.svg">
  <img src="docs/banner-light.svg" alt="Chatcurso: turn AI conversations and web clippings into cards. Spaced repetition, entirely local." width="100%">
</picture>

<div align="center">

![Chrome](https://img.shields.io/badge/Chrome-Manifest_V3-14171A?style=flat-square&logo=googlechrome&logoColor=white)
![Local only](https://img.shields.io/badge/storage-IndexedDB,_local_only-0E9384?style=flat-square)
![No network](https://img.shields.io/badge/network_calls-zero-14171A?style=flat-square)
![React](https://img.shields.io/badge/React_19-TypeScript-14171A?style=flat-square&logo=react&logoColor=white)
![Tests](https://img.shields.io/badge/vitest-45_passing-14171A?style=flat-square&logo=vitest&logoColor=white)
![MIT](https://img.shields.io/badge/License-MIT-14171A?style=flat-square)

</div>

You ask an AI something good, get a good answer, and never see it again. Chatcurso keeps the whole
thread, lets you clip anything else you read on the web, and turns both into review cards on an SM-2
schedule. It is an extension, not a service: no account, no server, and no `fetch` to anywhere.
Everything sits in IndexedDB on your own machine, which is also why it works with the network off.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/flow-dark.svg">
  <img src="docs/flow-light.svg" alt="Capture, clip, make cards, review" width="100%">
</picture>

Capture is **whole-thread and idempotent**, not incremental. The content script waits for a reply to
finish streaming, then hands the entire conversation to the service worker, which owns every write.
Re-sending everything is cheap, and it means an edited or regenerated answer corrects itself on the
next pass instead of leaving a stale copy behind. Conversation ids are `${source}:${externalId}`, so
two sites can never collide and re-capturing a thread updates it in place.

## Screenshots

<!-- SCREENSHOT SLOTS. Drop your own PNGs into docs/screenshots/ and swap each src below.
     panel.png     the side panel beside a live ChatGPT or Claude thread
     library.png   the notebook: library list plus the reader open on one thread
     review.png    a review session, card face up, the four grade buttons visible
     search.png    a search with filters on, results from more than one source -->

| Side panel | The notebook |
| :---: | :---: |
| <img src="https://placehold.co/960x600/F2F4F2/14171A/png?text=Side+panel" alt="The side panel beside a live thread" width="100%"> | <img src="https://placehold.co/960x600/F2F4F2/14171A/png?text=Library+and+reader" alt="Library list with the reader open" width="100%"> |
| **A review session** | **Search** |
| <img src="https://placehold.co/960x600/F2F4F2/14171A/png?text=Review" alt="A card mid-review with the four grades" width="100%"> | <img src="https://placehold.co/960x600/F2F4F2/14171A/png?text=Search" alt="Filtered search across sources" width="100%"> |

## What it does

| | |
| --- | --- |
| **Capture** | Whole threads from ChatGPT, Claude and Gemini, through one adapter per site |
| **Clip** | Any selected text on any page, from the context menu or `Alt+Shift+C` |
| **Search** | Offline full text across messages and clips, filtered by source, role, tag or star |
| **Cards** | Question-and-answer or cloze, built from a message, a clip, or typed by hand |
| **Review** | SM-2 scheduling with four grades, all arithmetic, no model and no network |
| **Organise** | Stars, tags, per-item notes, renameable threads, archive |
| **Get out** | JSON backup and restore, plus Markdown export |

Anything captured by v0.1 is imported automatically the first time v0.2 runs.

## Install

Not on the Chrome Web Store yet, so build it and load it unpacked:

```bash
git clone https://github.com/XinyunZhang5/Chatcurso.git
cd Chatcurso
npm install
npm run build          # writes dist/
```

Then `chrome://extensions`, Developer mode, **Load unpacked**, and pick `dist/`.

Open the side panel from the toolbar icon, or the full notebook with `Alt+Shift+N`.

## Design notes

**IndexedDB, not `chrome.storage.local`.** Assistant answers are large. `storage.local` tops out at a
few MB without `unlimitedStorage` and, more to the point, has no indexes, so every search would mean
deserializing the entire corpus. Dexie gives real indexes, including a `*kw` multiEntry index that
turns each query token into a primary-key set. Search intersects those sets for AND semantics and
only fetches the survivors, so a keystroke costs a handful of index lookups.

**The service worker owns every write.** Content scripts run on the host page's origin and cannot
open the extension's IndexedDB, so they post their scrapes to the worker. It is also the only context
that outlives the side panel, which is why the legacy migration and the context-menu clipper live
there.

**Site adapters keep their selectors in one block.** These sites ship unannounced markup changes. Each
adapter declares its selectors in a labelled list at the top of its file, so when capture breaks the
fix is editing that list rather than reading the logic. `probe()` reports whether an adapter still
recognises the page, so the extension can say so out loud instead of silently recording nothing.

**Scheduling is arithmetic.** SM-2 over the grades you give yourself: ease clamped to 1.3 to 3.0, and
a lapsed card returns in the same session rather than tomorrow. No model is involved, which is what
lets review work offline.

## Layout

```
src/
  background/     the service worker: owns writes, context menu, legacy migration
  content/        per-site capture
    adapters/     chatgpt, claude, gemini, each with its selector block
  lib/            db (Dexie), store, search, tokenize, sm2, transfer, migrate, types
  ui/
    sidepanel/    conversation list and search hits, beside the page
    app/          the notebook: library, reader, search, tags, clips, review, backup
public/manifest.json
scripts/build.mjs
```

## Development

```bash
npm run dev        # watch build into dist/
npm run test       # vitest
npm run check      # typecheck, then tests, then build
```

The data-layer tests run against `fake-indexeddb` rather than a mocked database, so migrations,
scheduling, tokenizing and store writes are exercised for real. Only the `chrome.*` surface is
stubbed. 45 tests across 4 files.

## Permissions

`storage` and `unlimitedStorage` for the corpus, `sidePanel` for the panel, `contextMenus` for the
clipper, and `tabs`, `activeTab` and `scripting` for jump-to-message. Host permissions are limited to
`chatgpt.com`, `chat.openai.com`, `claude.ai` and `gemini.google.com`. There are no other hosts,
because there is nothing to talk to.

## Limits

- Chrome only, and only the four sites above.
- Capture depends on site markup. When a site rewrites its DOM, that adapter's selector block needs
  updating.
- There is no sync. A backup file is the sync story.

## License

MIT
