import { TrackRow } from './TrackRow'
import { DownloadButton } from './DownloadButton'
import type { AlbumDetail, TrackWithMatch, AlbumJob } from '../types'

interface Props {
  album: AlbumDetail
  tracks: TrackWithMatch[]
  loading: boolean
  error: string | null
  jobs: Map<string, AlbumJob>
  onDownloadAlbum: () => void
  onDownloadTrack: (track: TrackWithMatch) => void
  onClose: () => void
}

export function TracklistPanel({
  album,
  tracks,
  loading,
  error,
  jobs,
  onDownloadAlbum,
  onDownloadTrack,
  onClose,
}: Props) {
  const getTrackState = (index: number) => {
    for (const job of jobs.values()) {
      if (job.artist === album.artist && job.album === album.title) {
        const t = job.tracks[index]
        if (t) return t
      }
    }
    return null
  }

  const anyLoading = tracks.some(t => t.yt_loading)
  const readyCount = tracks.filter(t => t.yt !== null).length

  return (
    <div className="panel-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="tracklist-panel">
        <div className="panel-header">
          <div className="panel-header-left">
            {album.cover_url && (
              <img src={album.cover_url} alt={album.title} className="panel-cover" />
            )}
            <div>
              <h2>{album.title}</h2>
              <p className="panel-artist">{album.artist} {album.year ? `· ${album.year}` : ''}</p>
              <p className="panel-meta">{album.track_count} tracks</p>
            </div>
          </div>
          <div className="panel-actions">
            <DownloadButton
              status="idle"
              onClick={onDownloadAlbum}
              label={`Download All (${readyCount}/${tracks.length})`}
              disabled={anyLoading || readyCount === 0}
            />
            <button className="close-btn" onClick={onClose}>✕</button>
          </div>
        </div>

        {loading && <p className="panel-loading">Loading tracklist…</p>}
        {error && <p className="panel-error">{error}</p>}

        <div className="track-list">
          {tracks.map(track => {
            const state = getTrackState(track.index)
            return (
              <TrackRow
                key={track.index}
                track={track}
                status={state?.status ?? 'idle'}
                percent={state?.percent ?? 0}
                onDownload={() => onDownloadTrack(track)}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}
