import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Play, GitBranch, Clock, Bookmark, TrendingUp, AlertCircle } from 'lucide-react'
import { scansAPI, reposAPI, bookmarksAPI, configAPI } from '../api'
import './Dashboard.css'

export default function Dashboard() {
  const [stats, setStats] = useState({ repos: 0, scans: 0, issues: 0, bookmarks: 0 })
  const [recentScans, setRecentScans] = useState([])
  const [hasToken, setHasToken] = useState(true)
  const [repos, setRepos] = useState([])
  const [selectedRepos, setSelectedRepos] = useState([])
  const [mode, setMode] = useState('full')
  const [daysBack, setDaysBack] = useState(60)
  const [launching, setLaunching] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    load()
  }, [])

  async function load() {
    try {
      const [reposRes, scansRes, bookmarksRes, configRes] = await Promise.all([
        reposAPI.list(),
        scansAPI.list(),
        bookmarksAPI.list(),
        configAPI.get(),
      ])
      setRepos(reposRes.data)
      setSelectedRepos(reposRes.data.filter(r => r.active).map(r => r.id))
      setRecentScans(scansRes.data.slice(0, 5))
      setHasToken(configRes.data.has_token)

      const totalIssues = scansRes.data.reduce((s, sc) => s + (sc.total_found || 0), 0)
      setStats({
        repos: reposRes.data.length,
        scans: scansRes.data.length,
        issues: totalIssues,
        bookmarks: bookmarksRes.data.length,
      })
    } catch (e) {
      console.error(e)
    }
  }

  async function startScan() {
    if (!hasToken) { navigate('/settings'); return }
    if (!selectedRepos.length) return
    setLaunching(true)
    try {
      const res = await scansAPI.create({ repo_ids: selectedRepos, mode, days_back: daysBack })
      navigate(`/scans/${res.data.id}`)
    } catch (e) {
      console.error(e)
      setLaunching(false)
    }
  }

  const statusBadge = (status) => {
    const map = {
      done: 'badge-green',
      running: 'badge-cyan',
      pending: 'badge-yellow',
      error: 'badge-red',
    }
    return `badge ${map[status] || 'badge-gray'}`
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
        <p className="page-sub">Find open GitHub issues for GSoC contributions</p>
      </div>

      {!hasToken && (
        <div className="alert-banner">
          <AlertCircle size={16} />
          <span>GitHub token not configured. <a onClick={() => navigate('/settings')}>Set it up →</a></span>
        </div>
      )}

      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-value">{stats.repos}</div>
          <div className="stat-label">Repos tracked</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.scans}</div>
          <div className="stat-label">Scans run</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.issues}</div>
          <div className="stat-label">Issues found</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.bookmarks}</div>
          <div className="stat-label">Bookmarked</div>
        </div>
      </div>

      <div className="dash-grid">
        {/* New Scan Panel */}
        <div className="card scan-launcher">
          <div className="card-title">
            <Play size={16} />
            New Scan
          </div>

          <div className="form-group">
            <label>Repos to scan</label>
            {repos.length === 0 ? (
              <p className="hint">No repos added yet. <a onClick={() => navigate('/repos')}>Add repos →</a></p>
            ) : (
              <div className="repo-checklist">
                {repos.map(r => (
                  <label key={r.id} className="repo-check">
                    <input
                      type="checkbox"
                      checked={selectedRepos.includes(r.id)}
                      onChange={e => {
                        if (e.target.checked) setSelectedRepos(s => [...s, r.id])
                        else setSelectedRepos(s => s.filter(id => id !== r.id))
                      }}
                    />
                    <span className="mono">{r.url}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Scan mode</label>
              <select className="input" value={mode} onChange={e => setMode(e.target.value)}>
                <option value="full">Full (thorough)</option>
                <option value="quick">Quick (no PR/comment checks)</option>
              </select>
            </div>
            <div className="form-group">
              <label>Days back</label>
              <select className="input" value={daysBack} onChange={e => setDaysBack(Number(e.target.value))}>
                <option value={14}>14 days</option>
                <option value={30}>30 days</option>
                <option value={60}>60 days</option>
                <option value={90}>90 days</option>
              </select>
            </div>
          </div>

          <button
            className="btn btn-primary"
            style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
            onClick={startScan}
            disabled={launching || !selectedRepos.length}
          >
            {launching ? <span className="spinner" /> : <Play size={14} />}
            {launching ? 'Starting...' : `Scan ${selectedRepos.length} repo${selectedRepos.length !== 1 ? 's' : ''}`}
          </button>
        </div>

        {/* Recent Scans */}
        <div className="card">
          <div className="card-title">
            <Clock size={16} />
            Recent Scans
          </div>
          {recentScans.length === 0 ? (
            <div className="empty-state" style={{ padding: '30px 0' }}>
              <p>No scans yet</p>
            </div>
          ) : (
            <div className="recent-scans">
              {recentScans.map(scan => (
                <div
                  key={scan.id}
                  className="recent-scan-row"
                  onClick={() => navigate(`/scans/${scan.id}`)}
                >
                  <div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                      Scan #{scan.id} · {scan.mode}
                    </div>
                    <div style={{ fontSize: 13, marginTop: 2 }}>
                      {scan.total_found || 0} issues · {new Date(scan.created_at).toLocaleDateString()}
                    </div>
                  </div>
                  <span className={statusBadge(scan.status)}>{scan.status}</span>
                </div>
              ))}
            </div>
          )}
          {recentScans.length > 0 && (
            <button className="btn btn-ghost" style={{ width: '100%', marginTop: 12, justifyContent: 'center' }}
              onClick={() => navigate('/scans')}>
              View all scans
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
