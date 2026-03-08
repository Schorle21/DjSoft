export interface Album {
  mbid: string
  title: string
  artist: string
  year: string | null
  track_count: number
  cover_url: string | null
  country: string | null
  label: string | null
}

export interface Track {
  index: number
  number: string
  title: string
  duration_s: number
  duration_str: string
  recording_id: string | null
}

export interface AlbumDetail extends Album {
  tracks: Track[]
}

export interface YouTubeMatch {
  url: string
  youtube_title: string
  channel: string
  duration_s: number
  duration_str: string
  thumbnail: string
  view_count: number
}

export interface TrackWithMatch extends Track {
  yt: YouTubeMatch | null
  yt_loading: boolean
  yt_error: boolean
}

export type DownloadStatus = 'idle' | 'queued' | 'downloading' | 'done' | 'error'

export interface TrackDownloadState {
  status: DownloadStatus
  percent: number
  speed: string
  eta: string
  filepath?: string
  error?: string
}

export interface AlbumJob {
  job_id: string
  artist: string
  album: string
  tracks: Record<number, TrackDownloadState>
  overall_status: DownloadStatus
}
