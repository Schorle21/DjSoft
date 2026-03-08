import { useState, useCallback } from 'react'
import { api } from '../api'
import type { AlbumDetail, TrackWithMatch } from '../types'

export function useTracklist() {
  const [album, setAlbum] = useState<AlbumDetail | null>(null)
  const [tracks, setTracks] = useState<TrackWithMatch[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (mbid: string) => {
    setLoading(true)
    setError(null)
    setAlbum(null)
    setTracks([])

    try {
      const data = await api.getTracklist(mbid)
      setAlbum(data)

      // Show tracks immediately while YouTube matches load
      setTracks(data.tracks.map(t => ({ ...t, yt: null, yt_loading: true, yt_error: false })))

      // Fetch all YouTube matches in one batch call (single yt-dlp process)
      const queries = data.tracks.map(t => ({ artist: data.artist, title: t.title }))
      try {
        const matches = await api.youtubeMatchBatch(queries)
        setTracks(
          data.tracks.map((t, i) => ({
            ...t,
            yt: matches[i] ?? null,
            yt_loading: false,
            yt_error: matches[i] === null,
          }))
        )
      } catch {
        setTracks(prev => prev.map(t => ({ ...t, yt_loading: false, yt_error: true })))
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load tracklist')
    } finally {
      setLoading(false)
    }
  }, [])

  const clear = useCallback(() => {
    setAlbum(null)
    setTracks([])
    setError(null)
  }, [])

  return { album, tracks, loading, error, load, clear }
}
