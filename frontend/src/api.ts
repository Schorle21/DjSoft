import type { Album, AlbumDetail, YouTubeMatch } from './types'

const BASE = '/api'

async function get<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path)
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || res.statusText)
  }
  return res.json()
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || res.statusText)
  }
  return res.json()
}

async function patch<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(res.statusText)
  return res.json()
}

export const api = {
  searchAlbums: (q: string, limit = 20) =>
    get<Album[]>(`/albums?q=${encodeURIComponent(q)}&limit=${limit}`),

  getTracklist: (mbid: string) =>
    get<AlbumDetail>(`/albums/${mbid}/tracks`),

  youtubeMatch: (artist: string, title: string) =>
    get<YouTubeMatch>(`/youtube/match?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(title)}`),

  youtubeMatchBatch: (queries: { artist: string; title: string }[]) =>
    post<(YouTubeMatch | null)[]>('/youtube/match-batch', { queries }),

  queueDownload: (body: {
    job_id: string
    artist: string
    album: string
    tracks: { index: number; title: string; url: string; number: string }[]
    cover_url?: string | null
    year?: string | null
  }) => post<{ job_id: string; status: string }>('/download', body),

  getConfig: () => get<Record<string, unknown>>('/config'),

  updateConfig: (body: Record<string, unknown>) =>
    patch<Record<string, unknown>>('/config', body),

  listDownloads: () => get<string[]>('/downloads'),
}
