import { useState, useCallback } from 'react'
import { SearchBar } from './components/SearchBar'
import { AlbumGrid } from './components/AlbumGrid'
import { TracklistPanel } from './components/TracklistPanel'
import { DownloadQueue } from './components/DownloadQueue'
import { useAlbumSearch } from './hooks/useAlbumSearch'
import { useTracklist } from './hooks/useTracklist'
import { useDownload } from './hooks/useDownload'
import { api } from './api'
import type { Album, TrackWithMatch } from './types'
import './index.css'

export default function App() {
  const { results, loading: searchLoading, error: searchError, query, search } = useAlbumSearch()
  const { album, tracks, loading: trackLoading, error: trackError, load, clear } = useTracklist()
  const { jobs, downloadAlbum, downloadTrack } = useDownload()

  const [selectedMbid, setSelectedMbid] = useState<string | null>(null)
  const [queuedMbids, setQueuedMbids] = useState<Set<string>>(new Set())
  const [batchProcessing, setBatchProcessing] = useState(false)
  const [batchStatus, setBatchStatus] = useState<string | null>(null)

  const handleSelectAlbum = (a: Album) => {
    setSelectedMbid(a.mbid)
    load(a.mbid)
  }

  const handleClose = () => {
    setSelectedMbid(null)
    clear()
  }

  const handleDownloadAlbum = async () => {
    if (!album) return
    await downloadAlbum(album, tracks)
  }

  const handleDownloadTrack = async (track: TrackWithMatch) => {
    if (!album) return
    await downloadTrack(album, track)
  }

  const handleQueueToggle = useCallback((a: Album) => {
    setQueuedMbids(prev => {
      const next = new Set(prev)
      if (next.has(a.mbid)) next.delete(a.mbid)
      else next.add(a.mbid)
      return next
    })
  }, [])

  const handleBatchDownload = useCallback(async () => {
    if (batchProcessing || queuedMbids.size === 0) return
    setBatchProcessing(true)
    const mbids = [...queuedMbids]
    for (let i = 0; i < mbids.length; i++) {
      const mbid = mbids[i]
      const albumObj = results.find(r => r.mbid === mbid)
      const label = albumObj ? `${albumObj.artist} — ${albumObj.title}` : mbid
      setBatchStatus(`(${i + 1}/${mbids.length}) Finding tracks: ${label}`)
      try {
        const data = await api.getTracklist(mbid)
        setBatchStatus(`(${i + 1}/${mbids.length}) Matching YouTube: ${label}`)
        const queries = data.tracks.map(t => ({ artist: data.artist, title: t.title }))
        const matches = await api.youtubeMatchBatch(queries)
        const tracksWithMatches = data.tracks.map((t, idx) => ({
          ...t,
          yt: matches[idx] ?? null,
          yt_loading: false,
          yt_error: matches[idx] === null,
        }))
        setBatchStatus(`(${i + 1}/${mbids.length}) Queuing: ${label}`)
        await downloadAlbum(data, tracksWithMatches)
      } catch {
        // skip failed albums silently and continue
      }
    }
    setQueuedMbids(new Set())
    setBatchProcessing(false)
    setBatchStatus(null)
  }, [batchProcessing, queuedMbids, results, downloadAlbum])

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-logo">DJ<span>Soft</span></h1>
        <p className="app-tagline">Search albums · Preview tracks · Download MP3s</p>
      </header>

      <main className="app-main">
        <SearchBar onSearch={search} loading={searchLoading} />

        {searchError && <p className="global-error">{searchError}</p>}

        <AlbumGrid
          albums={results}
          selectedMbid={selectedMbid}
          onSelect={handleSelectAlbum}
          query={query}
          queuedMbids={queuedMbids}
          onQueue={handleQueueToggle}
          onBatchDownload={handleBatchDownload}
          onClearQueue={() => setQueuedMbids(new Set())}
          batchProcessing={batchProcessing}
          batchStatus={batchStatus}
        />
      </main>

      {album && (
        <TracklistPanel
          album={album}
          tracks={tracks}
          loading={trackLoading}
          error={trackError}
          jobs={jobs}
          onDownloadAlbum={handleDownloadAlbum}
          onDownloadTrack={handleDownloadTrack}
          onClose={handleClose}
        />
      )}

      <DownloadQueue jobs={jobs} />
    </div>
  )
}
