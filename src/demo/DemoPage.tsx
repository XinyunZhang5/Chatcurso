import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowClockwise,
  ArrowSquareOut,
  BookmarkSimple,
  GithubLogo,
  Moon,
  Sun,
} from '@phosphor-icons/react'
import { db } from '@/lib/db'
import { notifyChanged } from '@/lib/db'
import { useTheme } from '@/ui/hooks'
import { SidePanel } from '@/ui/sidepanel/SidePanel'
import { Notebook } from '@/ui/app/Notebook'
import { MockChat } from './MockChat'
import { OPEN_NOTEBOOK_EVENT } from './chrome-stub'
import { seedSampleData } from './sample-data'

const REPO = 'https://github.com/XinyunZhang5/Chatcurso'

/**
 * The public demo.
 *
 * Everything below the hero is the shipped extension, mounted in a plain tab
 * with the `chrome.*` calls stubbed. That is only possible because the product
 * has no backend: there is no server to point a demo at, so the demo can be the
 * thing itself rather than a video of it.
 */
export function DemoPage() {
  const [theme, toggleTheme] = useTheme()
  const notebookRef = useRef<HTMLElement>(null)
  const [resetting, setResetting] = useState(false)

  // The side panel's Notebook button asks the worker to open a tab. Here there
  // is no tab to open, so it scrolls to the notebook further down the page.
  useEffect(() => {
    const scroll = () => notebookRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.addEventListener(OPEN_NOTEBOOK_EVENT, scroll)
    return () => window.removeEventListener(OPEN_NOTEBOOK_EVENT, scroll)
  }, [])

  const reset = useCallback(() => {
    setResetting(true)
    void (async () => {
      await Promise.all([
        db.conversations.clear(),
        db.messages.clear(),
        db.clips.clear(),
        db.cards.clear(),
        db.reviews.clear(),
      ])
      await seedSampleData()
      notifyChanged()
      setResetting(false)
    })()
  }, [])

  return (
    <div className="min-h-[100dvh] bg-bg text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-6 py-3">
          <BookmarkSimple size={18} weight="fill" className="text-accent" />
          <span className="mr-auto text-[14px] font-semibold tracking-[-0.01em]">Chatcurso</span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <a className="btn" href={REPO} target="_blank" rel="noreferrer">
            <GithubLogo size={15} weight="fill" />
            Source
          </a>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1240px] flex-col gap-20 px-6 pb-24 pt-16">
        <section className="grid items-start gap-10 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div>
            <h1 className="text-[38px] font-semibold leading-[1.08] tracking-[-0.03em] md:text-[52px]">
              Everything you learned from
              <br />
              an AI, still there in a month.
            </h1>
            <p className="mt-5 max-w-[46ch] text-[15px] leading-relaxed text-muted">
              Chatcurso captures your threads, keeps what you clip, and turns both into review cards.
              No account, no server, no network calls.
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <a className="btn btn-primary px-4 py-2.5" href={`${REPO}#install`}>
                Install it
              </a>
              <a
                className="btn px-4 py-2.5"
                href={`${REPO}/releases/latest`}
                target="_blank"
                rel="noreferrer"
              >
                <ArrowSquareOut size={15} />
                Download the build
              </a>
            </div>
          </div>

          <div className="panel p-5">
            <p className="text-[13px] leading-relaxed text-muted">
              The demo on this page is not a recording. It is the extension itself, running in this
              tab with the browser APIs stubbed out, reading and writing a real database in your own
              browser.
            </p>
            <p className="mt-3 text-[13px] leading-relaxed text-muted">
              Anything you change stays on your machine and survives a reload. Nothing is uploaded,
              here or in the extension.
            </p>
            <button
              type="button"
              className="btn mt-4"
              onClick={reset}
              disabled={resetting}
            >
              <ArrowClockwise size={14} />
              {resetting ? 'Resetting' : 'Reset the sample data'}
            </button>
          </div>
        </section>

        <section className="flex flex-col gap-5">
          <div className="max-w-[62ch]">
            <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Capture</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Press send in the simulated page. The panel beside it is the real side panel, updating
              through the same code path it uses next to a live tab. Open a turn to star it, jump
              back to it, or pull a card out of it.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_378px]">
            <div className="h-[560px]">
              <MockChat />
            </div>
            <div className="h-[560px] overflow-hidden rounded-panel border border-line">
              <SidePanel />
            </div>
          </div>
        </section>

        <section ref={notebookRef} className="flex flex-col gap-5">
          <div className="max-w-[62ch]">
            <h2 className="text-[26px] font-semibold tracking-[-0.02em]">The notebook</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Search runs offline across every turn and clipping, including Chinese, which is indexed
              by bigram rather than by single character. Try searching for{' '}
              <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[12.5px]">
                主动回忆
              </code>{' '}
              or{' '}
              <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[12.5px]">
                ease factor
              </code>
              . Review is SM-2, scheduled by arithmetic on your own grades.
            </p>
          </div>

          <div className="h-[760px] overflow-hidden rounded-panel border border-line">
            <Notebook />
          </div>
        </section>

        <section className="grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Install</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Not on the Chrome Web Store yet, so it loads unpacked. Chrome has blocked one click
              installs from outside the store since 2018, which is three steps rather than one.
            </p>
            <ol className="mt-4 flex flex-col gap-2.5 text-[13.5px] text-muted">
              <li>
                <span className="text-ink">Download and unzip</span> the latest build, or clone the
                repo and run <code className="font-mono text-[12.5px]">npm install &amp;&amp; npm run build</code>.
              </li>
              <li>
                <span className="text-ink">Open</span>{' '}
                <code className="font-mono text-[12.5px]">chrome://extensions</code> and turn on
                Developer mode.
              </li>
              <li>
                <span className="text-ink">Load unpacked</span> and pick the{' '}
                <code className="font-mono text-[12.5px]">dist</code> folder.
              </li>
            </ol>
          </div>

          <div>
            <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Why local only</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted">
              Your conversations with an AI are a record of what you did not know yet. That is not a
              thing to hand to a third party in exchange for a summary feature.
            </p>
            <p className="mt-3 text-[14px] leading-relaxed text-muted">
              So there is no summarising, no generated tags, and no AI written cards. Scheduling is
              arithmetic, search is an index, and the writing is yours. The extension declares no
              remote hosts and makes no requests.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3 px-6 py-6 text-[12.5px] text-faint">
          <span>MIT licensed.</span>
          <a className="hover:text-ink" href={REPO} target="_blank" rel="noreferrer">
            github.com/XinyunZhang5/Chatcurso
          </a>
        </div>
      </footer>
    </div>
  )
}
