<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/banner-dark.svg">
  <img src="docs/banner-light.svg" alt="Chatcurso: turn AI conversations and web clippings into cards. Spaced repetition, entirely local." width="100%">
</picture>

<div align="center">

[![Live demo](https://img.shields.io/badge/live_demo-try_it_in_the_browser-9a6a22?style=flat-square)](https://xinyunzhang5.github.io/Chatcurso/)
![Chrome](https://img.shields.io/badge/Chrome-Manifest_V3-211d26?style=flat-square&logo=googlechrome&logoColor=white)
![Local only](https://img.shields.io/badge/storage-IndexedDB,_local_only-211d26?style=flat-square)
![No network](https://img.shields.io/badge/network-off_by_default-211d26?style=flat-square)
![React](https://img.shields.io/badge/React_19-TypeScript-211d26?style=flat-square&logo=react&logoColor=white)
![Tests](https://img.shields.io/badge/vitest-104_passing-211d26?style=flat-square&logo=vitest&logoColor=white)
![MIT](https://img.shields.io/badge/License-MIT-211d26?style=flat-square)

</div>

You ask an AI something good, get a good answer, and never see it again. Chatcurso keeps the whole
thread, lets you clip anything else you read on the web, and turns both into review cards on an SM-2
schedule. It is an extension, not a service: no account, no server, and nothing uploaded. Everything sits in
IndexedDB on your own machine, which is also why it works with the network off.

## Try it without installing anything

### [xinyunzhang5.github.io/Chatcurso(Demo)](https://xinyunzhang5.github.io/Chatcurso/)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/capture-dark.svg">
  <img src="docs/capture-light.svg" alt="On the left, a simulated AI chat page with a send button. On the right, the Chatcurso side panel showing the captured thread broken into turns." width="100%">
</picture>

That page is not a video or a set of screenshots. It is this extension, running in an ordinary tab
with the `chrome.*` calls stubbed out and nothing else changed. Press send in the simulated page and
the panel beside it fills in, because that button runs the same `ingestConversation` the service
worker runs. Select text to clip it, jump from a saved turn back to where it came from, then scroll
down and search, annotate, and review in the real notebook.

The simulated page borrows no layout or mark from ChatGPT, Claude, or Gemini, and says on its face
that it is a stand-in. Everything to the right of it is the code that ships.

Being able to demo this way is a side effect of the architecture. There is no backend to point a demo
at, so the demo can be the product itself.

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

## What it does

| | |
| --- | --- |
| **Capture** | Whole threads from ChatGPT, Claude and Gemini, through one adapter per site |
| **Clip** | Any selected text on any page, from the context menu or `Alt+Shift+C` |
| **Search** | Offline full text across messages and clips, filtered by source, role, tag or star |
| **Cards** | Question-and-answer or cloze, built from a message, a clip, or typed by hand |
| **Suggest** | Picks out the numbers, identifiers and repeated terms worth hiding, by shape rather than by model |
| **Review** | SM-2 scheduling with four grades, all arithmetic, no model and no network |
| **Organise** | Stars, tags, per-item notes, renameable threads, archive |
| **Get out** | JSON backup and restore, plus Markdown export |

Anything captured by v0.1 is imported automatically the first time v0.2 runs.

## About the network

The extension declares no remote hosts, and **the code it loads by default contains no network API
at all** — not `fetch`, not `XMLHttpRequest`, not a WebSocket. That is checked on every build rather
than asserted:

```bash
npm run audit:network
```

The script walks the static import graph from every entry point and fails if a network call appears
anywhere the browser loads without your say-so. Try it with a `fetch` pasted into the build and it
exits non-zero.

There is exactly one exception, and it is off until you turn it on. **Card generation** will read a
thread and draft cards from it using *your own* Anthropic API key. It is opt-in three times over:
the key is blank by default, `api.anthropic.com` is an `optional_host_permission` that is requested
only when you ask, and the code that talks to the API lives in a chunk that is not downloaded until
you use it. The audit reports that chunk separately, so you can see exactly what it is.

Everything else keeps working with it switched off, including the blank suggestions above, which are
string matching over text you already have.

## Install

Not on the Chrome Web Store yet. Chrome has blocked installing extensions from outside the store
since version 71, so there is no one click option from here, however the download is packaged: grab
the zip from [the latest release](https://github.com/XinyunZhang5/Chatcurso/releases/latest) and
unzip it, or build from source:

```bash
git clone https://github.com/XinyunZhang5/Chatcurso.git
cd Chatcurso
npm install
npm run build          # writes dist/
```

Either way, finish in the browser: open `chrome://extensions`, turn on Developer mode, choose
**Load unpacked**, and pick the folder.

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
fix is editing that list rather than reading the logic. When an adapter stops matching anything on a
page that clearly has messages, the content script names the file to edit in the page console rather
than silently recording nothing.

**Scheduling is arithmetic.** SM-2 over the grades you give yourself: ease clamped to 1.3 to 3.0, and
a lapsed card returns in the same session rather than tomorrow. No model is involved, which is what
lets review work offline.

## Layout

```
src/
  background/     the service worker: owns writes, context menu, legacy migration
  content/        per-site capture
    adapters/     chatgpt, claude, gemini, each with its selector block
  lib/            db (Dexie), store, search, tokenize, sm2, candidates, transfer, migrate, types
                  generate.ts is the one network-touching file, loaded on demand only
  demo/           the public demo: chrome stub, sample corpus, landing page
  ui/
    sidepanel/    conversation list and search hits, beside the page
    app/          the notebook: library, reader, search, tags, clips, review, backup
public/manifest.json
scripts/         build, icon and diagram generators
```

## Development

```bash
npm run dev        # watch build into dist/
npm run demo       # the demo site on a dev server, with sample data
npm run test       # vitest
npm run check      # typecheck, tests, build, network audit, demo build
```

`npm run demo` doubles as the design harness. The `chrome.*` stub and the sample corpus live in
`src/demo/`, so the side panel and the notebook can be worked on in a normal tab without reloading
the extension or re-capturing real threads.

The data-layer tests run against `fake-indexeddb` rather than a mocked database, so migrations,
scheduling, tokenizing and store writes are exercised for real. Only the `chrome.*` surface is
stubbed. 70 tests across 6 files.

The README artwork is generated, not drawn: `npm run diagram` and `npm run icons` re-emit the SVGs
and the PNG icons from the palette in `src/ui/theme.css`, so a colour change is one edit rather than
a hunt through coordinates.

## Permissions

`storage` and `unlimitedStorage` for the corpus, `sidePanel` for the panel, `contextMenus` for the
clipper, and `tabs`, `activeTab` and `scripting` for jump-to-message. Host permissions are limited to
`chatgpt.com`, `chat.openai.com`, `claude.ai` and `gemini.google.com`.

`api.anthropic.com` is declared as an **optional** host permission, so a default install never holds
it. Chrome asks the first time you enable card generation, and Settings can hand it back.

## Limits

- Chrome only, and only the four sites above.
- Capture depends on site markup. When a site rewrites its DOM, that adapter's selector block needs
  updating.
- There is no sync. A backup file is the sync story, and it deliberately excludes your API key.
- Card generation costs whatever your own key costs. The model writes drafts; grading them is still
  your job, which is the part that does the remembering.

## License

MIT
