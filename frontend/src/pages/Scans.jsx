import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2, RefreshCw, ChevronRight, Clock, CheckCircle, XCircle, Loader } from 'lucide-react'
import { scansAPI, reposAPI } from '../api'
import './Scans.css'

const STATUS_ICON = {
  done:    <CheckCircle size={14} style={{ color: 'var(--green)' }} />,
  running: <Loader size={14} style={{ color: 'var(--cyan)', animation: 'spin 1s linear infinite' }} />,
  pending: <Clock size={14} style={{ color: 'var(--yellow)' }} />,
  error:   <XCircle size={14} style={{ color: 'var(--red)' }} />,
}

const STATUS_BADGE = {
  done:    'badge-green',
  running: 'badge-cyan',
  pending: 'badge-yellow',
  error:   'badge-red',
}

export default function Scans() {
  const [scans, setScans] = useState([])
  const [repos, setRepos] = useState([])
  const [deleting, setDeleting] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    load()
    // Poll for running scans
    const interval = setInterval(() => {
      setScans(s => {
        if (s.some(sc => sc.status === 'running' || sc.status === 'pending')) {
          load()
        }
        return s
      })
    }, 3000)
    return () => clearInterval(interval)
  }, [])

  async function load() {
    const [scansRes, reposRes] = await Promise.all([scansAPI.list(), reposAPI.list()])
    setScans(scansRes.data)
    setRepos(reposRes.data)
  }

  async function deleteScan(e, id) {
    e.stopPropagation()
    setDeleting(id)
    await scansAPI.delete(id)
    setScans(s => s.filter(x => x.id !== id))
    setDeleting(null)
  }

  async function refreshScan(e, id) {
    e.stopPropagation()
    await scansAPI.refresh(id)
    await load()
    navigate(`/scans/${id}`)
  }

  function repoNames(scan) {
    if (!scan.repo_ids) return '—'
    const ids = typeof scan.repo_ids === 'string' ? JSON.parse(scan.repo_ids) : scan.repo_ids
    const names = ids.map(id => repos.find(r => r.id === id)?.url || `#${id}`)
    if (names.length <= 2) return names.join(', ')
    return `${names[0]}, ${names[1]} +${names.length - 2} more`
  }

  function duration(scan) {
    if (!scan.started_at || !scan.finished_at) return null
    const ms = new Date(scan.finished_at) - new Date(scan.started_at)
    const s = Math.round(ms / 1000)
    if (s < 60) return `${s}s`
    return `${Math.floor(s / 60)}m ${s % 60}s`
  }

  return (
    <div className="page">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">Scans</h1>
          <p className="page-sub">History of all issue scans</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/')}>
          <Plus size={14} /> New Scan
        </button>
      </div>

      {scans.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🔍</div>
          <h3>No scans yet</h3>
          <p>Start a scan from the dashboard to find open GSoC issues</p>
          <button className="btn btn-primary" onClick={() => navigate('/')}>Go to Dashboard</button>
        </div>
      ) : (
        <div className="scans-list">
          {scans.map(scan => (
            <div key={scan.id} className="scan-row" onClick={() => navigate(`/scans/${scan.id}`)}>
              <div className="scan-row-left">
                <div className="scan-status-icon">
                  {STATUS_ICON[scan.status] || STATUS_ICON.pending}
                </div>
                <div className="scan-info">
                  <div className="scan-name">
                    Scan #{scan.id}
                    <span className="scan-mode">{scan.mode}</span>
                    <span className="scan-mode">{scan.days_back}d</span>
                  </div>
                  <div className="scan-repos mono">{repoNames(scan)}</div>
                </div>
              </div>

              <div className="scan-row-right">
                {scan.total_found > 0 && (
                  <span className="scan-count">
                    {scan.total_found} issue{scan.total_found !== 1 ? 's' : ''}
                  </span>
                )}
                <span className={`badge ${STATUS_BADGE[scan.status] || 'badge-gray'}`}>
                  {scan.status}
                </span>
                <span className="scan-date mono">
                  {new Date(scan.created_at).toLocaleDateString()}
                </span>
                {duration(scan) && (
                  <span className="scan-duration mono">{duration(scan)}</span>
                )}
                <div className="scan-btns" onClick={e => e.stopPropagation()}>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={e => refreshScan(e, scan.id)}
                    disabled={scan.status === 'running' || scan.status === 'pending'}
                    title="Re-run scan"
                  >
                    <RefreshCw size={12} />
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={e => deleteScan(e, scan.id)}
                    disabled={deleting === scan.id}
                    title="Delete scan"
                  >
                    {deleting === scan.id ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <Trash2 size={12} />}
                  </button>
                </div>
                <ChevronRight size={14} style={{ color: 'var(--text-dimmer)' }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
