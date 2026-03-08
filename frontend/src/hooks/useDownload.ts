import { useState, useEffect, useRef, useCallback } from 'react'
import { api } from '../api'
import type { AlbumDetail, AlbumJob, DownloadStatus, TrackWithMatch } from '../types'

type JobMap = Map<string, AlbumJob>

export function useDownload() {
  const [jobs, setJobs] = useState<JobMap>(new Map())
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const connect = useCallback(() => {
    const wsUrl = `ws://${window.location.host}/ws/progress`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data)
      const { job_id, type } = msg

      setJobs(prev => {
        const next = new Map(prev)
        const job = next.get(job_id)
        if (!job) return prev

        const tracks = { ...job.tracks }

        if (type === 'track_start') {
          tracks[msg.track_index] = { status: 'downloading', percent: 0, speed: '', eta: '' }
        } else if (type === 'progress') {
          tracks[msg.track_index] = {
            status: 'downloading',
            percent: msg.percent,
            speed: msg.speed,
            eta: msg.eta,
          }
        } else if (type === 'track_done') {
          tracks[msg.track_index] = {
            status: 'done',
            percent: 100,
            speed: '',
            eta: '',
            filepath: msg.filepath,
          }
        } else if (type === 'error') {
          tracks[msg.track_index] = {
            status: 'error',
            percent: 0,
            speed: '',
            eta: '',
            error: msg.message,
          }
        } else if (type === 'album_done') {
          const allDone = Object.values(tracks).every(t => t.status === 'done' || t.status === 'error')
          next.set(job_id, { ...job, tracks, overall_status: allDone ? 'done' : 'error' })
          return next
        }

        next.set(job_id, { ...job, tracks })
        return next
      })
    }

    ws.onclose = () => {
      reconnectTimer.current = setTimeout(connect, 2000)
    }

    ws.onerror = () => {
      ws.close()
    }
  }, [])

  useEffect(() => {
    connect()
    return () => {
      wsRef.current?.close()
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current)
    }
  }, [connect])

  const downloadAlbum = useCallback(async (
    albumDetail: AlbumDetail,
    tracks: TrackWithMatch[]
  ) => {
    const { artist, title: album, cover_url, year } = albumDetail
    const job_id = crypto.randomUUID()
    const downloadTracks = tracks
      .filter(t => t.yt !== null)
      .map(t => ({
        index: t.index,
        title: t.title,
        url: t.yt!.url,
        number: t.number,
      }))

    if (downloadTracks.length === 0) return null

    // Register job locally before queuing
    const initialTracks: AlbumJob['tracks'] = {}
    for (const t of downloadTracks) {
      initialTracks[t.index] = { status: 'queued', percent: 0, speed: '', eta: '' }
    }

    setJobs(prev => {
      const next = new Map(prev)
      next.set(job_id, {
        job_id,
        artist,
        album,
        tracks: initialTracks,
        overall_status: 'queued',
      })
      return next
    })

    await api.queueDownload({ job_id, artist, album, tracks: downloadTracks, cover_url, year })
    return job_id
  }, [])

  const downloadTrack = useCallback(async (
    albumDetail: AlbumDetail,
    track: TrackWithMatch
  ) => {
    if (!track.yt) return null
    const { artist, title: album, cover_url, year } = albumDetail
    const job_id = crypto.randomUUID()

    setJobs(prev => {
      const next = new Map(prev)
      next.set(job_id, {
        job_id,
        artist,
        album,
        tracks: {
          [track.index]: { status: 'queued', percent: 0, speed: '', eta: '' },
        },
        overall_status: 'queued',
      })
      return next
    })

    await api.queueDownload({
      job_id,
      artist,
      album,
      tracks: [{ index: track.index, title: track.title, url: track.yt.url, number: track.number }],
      cover_url,
      year,
    })
    return job_id
  }, [])

  const getTrackStatus = useCallback((artist: string, album: string, trackIndex: number): DownloadStatus => {
    for (const job of jobs.values()) {
      if (job.artist === artist && job.album === album) {
        const t = job.tracks[trackIndex]
        if (t) return t.status
      }
    }
    return 'idle'
  }, [jobs])

  return { jobs, downloadAlbum, downloadTrack, getTrackStatus }
}
