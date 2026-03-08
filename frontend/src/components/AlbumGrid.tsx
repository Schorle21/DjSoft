import { AlbumCard } from './AlbumCard'
import type { Album } from '../types'

interface Props {
  albums: Album[]
  selectedMbid: string | null
  onSelect: (album: Album) => void
  query: string
  queuedMbids: Set<string>
  onQueue: (album: Album) => void
  onBatchDownload: () => void
  onClearQueue: () => void
  batchProcessing: boolean
  batchStatus: string | null
}

export function AlbumGrid({
  albums, selectedMbid, onSelect, query,
  queuedMbids, onQueue, onBatchDownload, onClearQueue,
  batchProcessing, batchStatus,
}: Props) {
  if (albums.length === 0) return null

  const queueCount = queuedMbids.size

  return (
    <div className="album-grid-wrapper">
      <div className="results-header">
        <p className="results-count">{albums.length} results for "{query}"</p>
        {queueCount > 0 && (
          <div className="batch-bar">
            <span className="batch-bar-count">{queueCount} album{queueCount > 1 ? 's' : ''} selected</span>
            {batchStatus && <span className="batch-bar-status">{batchStatus}</span>}
            <button
              className="batch-bar-btn batch-bar-btn--primary"
              onClick={onBatchDownload}
              disabled={batchProcessing}
            >
              {batchProcessing ? 'Processing…' : 'Download All'}
            </button>
            <button
              className="batch-bar-btn"
              onClick={onClearQueue}
              disabled={batchProcessing}
            >
              Clear
            </button>
          </div>
        )}
      </div>
      <div className="album-grid">
        {albums.map(album => (
          <AlbumCard
            key={album.mbid}
            album={album}
            selected={album.mbid === selectedMbid}
            queued={queuedMbids.has(album.mbid)}
            onClick={() => onSelect(album)}
            onQueue={e => { e.stopPropagation(); onQueue(album) }}
          />
        ))}
      </div>
    </div>
  )
}
