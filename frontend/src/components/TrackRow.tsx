import { DownloadButton } from './DownloadButton'
import type { TrackWithMatch, DownloadStatus } from '../types'

interface Props {
  track: TrackWithMatch
  status: DownloadStatus
  percent: number
  onDownload: () => void
}

export function TrackRow({ track, status, percent, onDownload }: Props) {
  return (
    <div className="track-row">
      <span className="track-num">{track.number}.</span>
      <div className="track-info">
        <span className="track-title">{track.title}</span>
        <span className="track-duration">{track.duration_str}</span>
      </div>
      <div className="track-yt">
        {track.yt_loading && <span className="yt-loading">Finding on YouTube…</span>}
        {!track.yt_loading && track.yt_error && (
          <span className="yt-error">Not found</span>
        )}
        {!track.yt_loading && track.yt && (
          <span className="yt-match" title={track.yt.youtube_title}>
            <a href={track.yt.url} target="_blank" rel="noreferrer">
              {track.yt.youtube_title.length > 50
                ? track.yt.youtube_title.slice(0, 47) + '…'
                : track.yt.youtube_title}
            </a>
            <span className="yt-channel"> · {track.yt.channel}</span>
          </span>
        )}
      </div>
      <DownloadButton
        status={status}
        percent={percent}
        onClick={onDownload}
        disabled={!track.yt || track.yt_loading}
      />
    </div>
  )
}
