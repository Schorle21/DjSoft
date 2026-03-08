import type { Album } from '../types'

interface Props {
  album: Album
  onClick: () => void
  selected: boolean
  queued: boolean
  onQueue: (e: React.MouseEvent) => void
}

const PLACEHOLDER = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250"><rect width="250" height="250" fill="%23222"/><text x="125" y="135" text-anchor="middle" fill="%23555" font-size="64">♪</text></svg>'

export function AlbumCard({ album, onClick, selected, queued, onQueue }: Props) {
  return (
    <div
      className={`album-card ${selected ? 'album-card--selected' : ''} ${queued ? 'album-card--queued' : ''}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && onClick()}
    >
      <div className="album-cover-wrap">
        <img
          src={album.cover_url || PLACEHOLDER}
          alt={album.title}
          className="album-cover"
          onError={e => { (e.target as HTMLImageElement).src = PLACEHOLDER }}
        />
        <button
          className={`album-queue-btn ${queued ? 'album-queue-btn--active' : ''}`}
          onClick={onQueue}
          title={queued ? 'Remove from batch download' : 'Add to batch download'}
          aria-label={queued ? 'Remove from batch download' : 'Add to batch download'}
        >
          {queued ? '✓' : '+'}
        </button>
      </div>
      <div className="album-info">
        <p className="album-title" title={album.title}>{album.title}</p>
        <p className="album-artist" title={album.artist}>{album.artist}</p>
        <p className="album-meta">
          {album.year && <span>{album.year}</span>}
          {album.track_count > 0 && <span>{album.track_count} tracks</span>}
        </p>
      </div>
    </div>
  )
}
