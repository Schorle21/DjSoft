import { useState } from 'react'
import type { AlbumJob } from '../types'

interface Props {
  jobs: Map<string, AlbumJob>
}

export function DownloadQueue({ jobs }: Props) {
  const [collapsed, setCollapsed] = useState(false)

  const activeJobs = [...jobs.values()].filter(
    j => j.overall_status !== 'done' || Object.values(j.tracks).some(t => t.status === 'downloading' || t.status === 'queued')
  )

  if (activeJobs.length === 0) return null

  return (
    <div className={`download-queue ${collapsed ? 'download-queue--collapsed' : ''}`}>
      <div className="queue-header" onClick={() => setCollapsed(c => !c)}>
        <span>Downloads ({activeJobs.length})</span>
        <span className="queue-toggle">{collapsed ? '▲' : '▼'}</span>
      </div>

      {!collapsed && (
        <div className="queue-jobs">
          {activeJobs.map(job => {
            const trackStates = Object.entries(job.tracks)
            const doneCount = trackStates.filter(([, t]) => t.status === 'done').length
            const totalCount = trackStates.length
            const currentTrack = trackStates.find(([, t]) => t.status === 'downloading')

            return (
              <div key={job.job_id} className="queue-job">
                <div className="queue-job-header">
                  <span className="queue-job-title">{job.artist} — {job.album}</span>
                  <span className="queue-job-count">{doneCount}/{totalCount}</span>
                </div>
                <div className="queue-progress-bar">
                  <div
                    className="queue-progress-fill"
                    style={{ width: `${totalCount > 0 ? (doneCount / totalCount) * 100 : 0}%` }}
                  />
                </div>
                {currentTrack && (
                  <div className="queue-current-track">
                    <span className="queue-track-name">
                      {job.tracks[Number(currentTrack[0])].percent.toFixed(0)}% · {currentTrack[1].speed}
                    </span>
                    {currentTrack[1].eta && (
                      <span className="queue-eta">ETA {currentTrack[1].eta}s</span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
