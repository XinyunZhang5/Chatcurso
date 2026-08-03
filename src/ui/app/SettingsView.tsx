import { useEffect, useState } from 'react'
import { CheckCircle, Eye, EyeSlash, Warning } from '@phosphor-icons/react'
import {
  GENERATION_MODELS,
  hasApiPermission,
  loadSettings,
  requestApiPermission,
  revokeApiPermission,
  saveSettings,
  type Settings,
} from '@/lib/settings'

/**
 * The one place the extension can be pointed at a network.
 *
 * Everything here is off until you fill it in. The wording is deliberately
 * plain about what turning it on costs and what leaves the machine, because
 * that is the trade the rest of the product exists to avoid making for you.
 */
export function SettingsView() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [granted, setGranted] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    void loadSettings().then(setSettings)
    void hasApiPermission().then(setGranted)
  }, [])

  if (!settings) return null

  const update = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    void saveSettings(next).then(() => {
      setStatus('Saved')
      setTimeout(() => setStatus(null), 1800)
    })
  }

  const configured = settings.apiKey.trim().length > 0 && granted

  return (
    <div className="mx-auto flex max-w-[68ch] flex-col gap-7 px-7 py-7">
      <header className="flex flex-col gap-2">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Card generation</h2>
        <p className="text-[14px] leading-relaxed text-muted">
          Chatcurso makes no network requests. This is the exception, and it is off until you turn
          it on: give it your own Anthropic API key and it will read a thread and draft review
          cards from it. Calls are billed to your key, not to anyone else.
        </p>
        <p className="text-[13.5px] leading-relaxed text-muted">
          Everything else keeps working with this switched off. Search, capture, clipping, and
          scheduling never touch the network, and the blank suggestions in the reader are plain
          text matching rather than a model.
        </p>
      </header>

      <section className="panel flex flex-col gap-4 p-4">
        <div className="flex items-center gap-2">
          {configured ? (
            <CheckCircle size={17} weight="fill" className="text-accent" />
          ) : (
            <Warning size={17} className="text-faint" />
          )}
          <span className="text-[13px] font-semibold">
            {configured ? 'Ready' : 'Not configured'}
          </span>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold text-muted">Anthropic API key</span>
          <div className="relative">
            <input
              className="field pr-9 font-mono text-[12.5px]"
              type={showKey ? 'text' : 'password'}
              value={settings.apiKey}
              placeholder="sk-ant-..."
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => update({ apiKey: e.target.value })}
            />
            <button
              type="button"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink"
              aria-label={showKey ? 'Hide the key' : 'Show the key'}
              onClick={() => setShowKey((v) => !v)}
            >
              {showKey ? <EyeSlash size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <span className="text-[11.5px] leading-relaxed text-faint">
            Stored in this browser profile only. It is deliberately left out of backup exports, so
            a backup file you share does not carry your key.
          </span>
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold text-muted">Network permission</span>
          {granted ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] text-muted">
                Granted for <code className="font-mono text-[12px]">api.anthropic.com</code>.
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => void revokeApiPermission().then(() => setGranted(false))}
              >
                Revoke
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn"
                onClick={() => void requestApiPermission().then(setGranted)}
              >
                Grant access to api.anthropic.com
              </button>
              <span className="text-[11.5px] text-faint">
                Requested only when you ask for it, never at install.
              </span>
            </div>
          )}
        </div>
      </section>

      <section className="panel flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold text-muted">Model</span>
          <div className="flex flex-wrap gap-1.5">
            {GENERATION_MODELS.map((model) => (
              <button
                key={model.id}
                type="button"
                className="pill"
                data-active={settings.modelId === model.id}
                onClick={() => update({ modelId: model.id })}
                title={model.note}
              >
                {model.label}
              </button>
            ))}
          </div>
          <span className="text-[11.5px] text-faint">
            {GENERATION_MODELS.find((m) => m.id === settings.modelId)?.note}
          </span>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[11.5px] font-semibold text-muted">
            Cards per thread: {settings.cardCount}
          </span>
          <input
            type="range"
            min={1}
            max={12}
            value={settings.cardCount}
            className="accent-accent"
            onChange={(e) => update({ cardCount: Number(e.target.value) })}
          />
          <span className="text-[11.5px] text-faint">
            An upper bound. Short threads produce fewer.
          </span>
        </label>
      </section>

      <p className="text-[12px] text-faint">
        {status ?? 'Changes save as you make them.'}
      </p>
    </div>
  )
}
