import type { DownloadStatus } from '../types'

interface Props {
  status: DownloadStatus
  percent?: number
  onClick: () => void
  label?: string
  disabled?: boolean
}

export function DownloadButton({ status, percent = 0, onClick, label = 'Download', disabled }: Props) {
  if (status === 'done') {
    return <span className="dl-btn dl-btn--done">✓ Done</span>
  }

  if (status === 'error') {
    return <span className="dl-btn dl-btn--error">✗ Error</span>
  }

  if (status === 'downloading') {
    return (
      <span className="dl-btn dl-btn--progress">
        <span className="dl-progress-ring">
          <svg viewBox="0 0 36 36" width="24" height="24">
            <circle
              cx="18" cy="18" r="15.9"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.2"
              strokeWidth="3"
            />
            <circle
              cx="18" cy="18" r="15.9"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeDasharray={`${percent} ${100 - percent}`}
              strokeDashoffset="25"
              strokeLinecap="round"
            />
          </svg>
        </span>
        {Math.round(percent)}%
      </span>
    )
  }

  if (status === 'queued') {
    return <span className="dl-btn dl-btn--queued">Queued…</span>
  }

  return (
    <button
      className="dl-btn dl-btn--idle"
      onClick={onClick}
      disabled={disabled}
    >
      ↓ {label}
    </button>
  )
}
