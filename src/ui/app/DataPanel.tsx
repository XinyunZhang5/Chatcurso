import { useRef, useState } from 'react'
import { DownloadSimple, UploadSimple } from '@phosphor-icons/react'
import { download, exportBackup, importBackup } from '@/lib/transfer'

/**
 * Backup and restore.
 *
 * With no account and no sync, a file on disk is the only copy that survives a
 * wiped profile, so this sits in the rail rather than behind a settings screen.
 */
export function DataPanel() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<string | null>(null)

  const exportAll = () => {
    void exportBackup().then((backup) => {
      const stamp = new Date(backup.exportedAt).toISOString().slice(0, 10)
      download(`chatcurso-${stamp}.json`, JSON.stringify(backup, null, 2), 'application/json')
      setStatus('Backup saved')
      setTimeout(() => setStatus(null), 2500)
    })
  }

  const onFile = (file: File) => {
    void file
      .text()
      .then((text) => importBackup(JSON.parse(text) as unknown))
      .then((result) => {
        setStatus(`Imported ${result.messages} turns, ${result.clips} clippings`)
        setTimeout(() => setStatus(null), 4000)
      })
      .catch((err: unknown) => {
        setStatus(err instanceof Error ? err.message : 'Import failed')
        setTimeout(() => setStatus(null), 5000)
      })
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-1.5">
        <button type="button" className="btn btn-ghost" onClick={exportAll}>
          <DownloadSimple size={14} />
          Back up
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
          <UploadSimple size={14} />
          Restore
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
          e.target.value = ''
        }}
      />

      {status && <p className="px-1 text-[11px] text-muted">{status}</p>}
    </div>
  )
}
