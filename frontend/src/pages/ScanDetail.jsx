import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  RefreshCw, Filter, Star, ChevronDown, Terminal,
  ArrowLeft, GitBranch, RotateCcw, CheckCircle, XCircle
} from 'lucide-react'
import { scansAPI, bookmarksAPI } from '../api'
import IssueCard from '../components/IssueCard'
import '../components/IssueCard.css'
import './ScanDetail.css'

const DIFFICULTIES = ['', 'EASY', 'MEDIUM', 'MEDIUM-HARD', 'HARD']

export default function ScanDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const scanId = Number(id)

  const [scan, setScan] = useState(null)
  const [issues, setIssues] = useState([])
  const [progress, setProgress] = useState(null)
  const [bookmarkedUrls, setBookmarkedUrls] = useState(new Set())
  const [bookmarkIds, setBookmarkIds] = useState({}) // url -> id

  // Filters
  const [filterBeginner, setFilterBeginner] = useState(false)
  const [filterDifficulty, setFilterDifficulty] = useState('')
  const [filterRepo, setFilterRepo] = useState('')
  const [searchText, setSearchText] = useState('')
  const [sortBy, setSortBy] = useState('score')

  // Log panel
  const [showLog, setShowLog] = useState(false)
  const logRef = useRef(null)

  const pollRef = useRef(null)

  const loadIssues = useCallback(async () => {
    const params = {}
    if (filterBeginner) params.beginner_only = '1'
    if (filterDifficulty) params.difficulty = filterDifficulty
    if (filterRepo) params.repo = filterRepo
    const res = await scansAPI.issues(scanId, params)
    setIssues(res.data)
  }, [scanId, filterBeginner, filterDifficulty, filterRepo])

  const loadScan = useCallback(async () => {
    const res = await scansAPI.get(scanId)
    setScan(res.data)
    if (res.data.progress) setProgress(res.data.progress)
    return res.data.status
  }, [scanId])

  useEffect(() => {
    loadScan()
    loadIssues()
    loadBookmarks()
  }, [scanId])

  // Re-fetch issues when filters change
  useEffect(() => {
    if (scan?.status === 'done') loadIssues()
  }, [filterBeginner, filterDifficulty, filterRepo])

  // Poll while running
  useEffect(() => {
    function startPolling() {
      pollRef.current = setInterval(async () => {
        const status = await loadScan()
        if (status === 'done' || status === 'error') {
          clearInterval(pollRef.current)
          loadIssues()
        }
      }, 1500)
    }

    if (scan?.status === 'running' || scan?.status === 'pending') {
      startPolling()
    }
    return () => clearInterval(pollRef.current)
  }, [scan?.status])

  // Auto-scroll log
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight
    }
  }, [progress?.log])

  async function loadBookmarks() {
    const res = await bookmarksAPI.list()
    const urls = new Set(res.data.map(b => b.issue_url))
    const ids = {}
    res.data.forEach(b => { ids[b.issue_url] = b.id })
    setBookmarkedUrls(urls)
    setBookmarkIds(ids)
  }

  async function handleRefresh() {
    await scansAPI.refresh(scanId)
    setScan(s => ({ ...s, status: 'pending' }))
    setIssues([])
    setProgress(null)
    await loadScan()
  }

  function handleBookmarkChange(action, url) {
    if (action === 'add') {
      setBookmarkedUrls(s => new Set([...s, url]))
      loadBookmarks()
    } else {
      const bId = bookmarkIds[url]
      if (bId) {
        bookmarksAPI.delete(bId).then(loadBookmarks)
        setBookmarkedUrls(s => { const n = new Set(s); n.delete(url); return n })
      }
    }
  }

  // Client-side text search + sort
  const filteredIssues = issues
    .filter(i => {
      if (!searchText) return true
      const q = searchText.toLowerCase()
      return i.title?.toLowerCase().includes(q) || i.repo?.toLowerCase().includes(q)
    })
    .sort((a, b) => {
      if (sortBy === 'score') return b.score - a.score
      if (sortBy === 'newest') return a.days_old - b.days_old
      if (sortBy === 'oldest') return b.days_old - a.days_old
      if (sortBy === 'comments') return b.comments - a.comments
      return 0
    })

  // Unique repos from issues
  const repoOptions = [...new Set(issues.map(i => i.repo))].sort()

  // Progress pct
  const progressPct = progress
    ? Math.round(((progress.repos_done || 0) / Math.max(progress.repos_total || 1, 1)) * 100)
    : 0

  const isRunning = scan?.status === 'running' || scan?.status === 'pending'

  return (
    <div className="page">
      {/* Header */}
      <div className="scan-detail-header">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/scans')}>
          <ArrowLeft size={13} /> Scans
        </button>
        <div style={{ flex: 1 }}>
          <div className="scan-detail-title">
            Scan #{scanId}
            {scan && (
              <span className={`badge ${scan.status === 'done' ? 'badge-green' : scan.status === 'error' ? 'badge-red' : scan.status === 'running' ? 'badge-cyan' : 'badge-yellow'}`}>
                {scan.status}
              </span>
            )}
          </div>
          {scan && (
            <div className="scan-detail-meta mono">
              {scan.mode} · {scan.days_back}d back · {new Date(scan.created_at).toLocaleString()}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {progress?.log?.length > 0 && (
            <button className={`btn btn-ghost btn-sm ${showLog ? 'active' : ''}`} onClick={() => setShowLog(s => !s)}>
              <Terminal size={13} /> Log
            </button>
          )}
          <button
            className="btn btn-primary btn-sm"
            onClick={handleRefresh}
            disabled={isRunning}
          >
            <RotateCcw size={13} />
            {isRunning ? 'Running...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Progress */}
      {isRunning && (
        <div className="progress-panel">
          <div className="progress-top">
            <div className="progress-label">
              <span className="spinner" style={{ width: 14, height: 14 }} />
              {progress?.current_repo
                ? <span className="mono">{progress.current_repo}</span>
                : <span>Starting scan...</span>
              }
            </div>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              {progress?.repos_done || 0}/{progress?.repos_total || '?'} repos
            </span>
          </div>
          {progress?.current_title && (
            <div className="progress-issue mono">
              Checking #{progress.current_issue}/{progress.total_issues}: {progress.current_title}
            </div>
          )}
          <div className="progress-bar-track">
            <div className="progress-bar-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {/* Log panel */}
      {showLog && progress?.log?.length > 0 && (
        <div className="log-panel" ref={logRef}>
          {progress.log.map((line, i) => (
            <div key={i} className="log-line">{line}</div>
          ))}
        </div>
      )}

      {/* Done summary */}
      {scan?.status === 'done' && (
        <div className="done-banner">
          <CheckCircle size={15} />
          Found <strong>{scan.total_found}</strong> issues
          {scan.finished_at && scan.started_at && (
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              · {Math.round((new Date(scan.finished_at) - new Date(scan.started_at)) / 1000)}s
            </span>
          )}
        </div>
      )}

      {scan?.status === 'error' && (
        <div className="error-banner">
          <XCircle size={15} />
          Scan failed: {scan.error || 'Unknown error'}
        </div>
      )}

      {/* Filters */}
      {issues.length > 0 && (
        <div className="filter-bar">
          <input
            className="input filter-search"
            placeholder="Search issues..."
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
          />

          <label className={`filter-toggle ${filterBeginner ? 'active' : ''}`}
            onClick={() => setFilterBeginner(s => !s)}>
            <Star size={12} /> Beginner
          </label>

          <select className="input filter-select" value={filterDifficulty}
            onChange={e => setFilterDifficulty(e.target.value)}>
            <option value="">All difficulties</option>
            {DIFFICULTIES.filter(Boolean).map(d => <option key={d} value={d}>{d}</option>)}
          </select>

          <select className="input filter-select" value={filterRepo}
            onChange={e => setFilterRepo(e.target.value)}>
            <option value="">All repos</option>
            {repoOptions.map(r => <option key={r} value={r}>{r}</option>)}
          </select>

          <select className="input filter-select" value={sortBy}
            onChange={e => setSortBy(e.target.value)}>
            <option value="score">Sort: Score</option>
            <option value="newest">Sort: Newest</option>
            <option value="oldest">Sort: Oldest</option>
            <option value="comments">Sort: Comments</option>
          </select>

          <span className="filter-count mono">
            {filteredIssues.length}/{issues.length}
          </span>
        </div>
      )}

      {/* Issue grid */}
      {filteredIssues.length > 0 ? (
        <div className="issues-grid">
          {filteredIssues.map(issue => (
            <IssueCard
              key={issue.id}
              issue={issue}
              bookmarkedUrls={bookmarkedUrls}
              onBookmarkChange={handleBookmarkChange}
            />
          ))}
        </div>
      ) : scan?.status === 'done' && issues.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🎯</div>
          <h3>No issues found</h3>
          <p>Try adjusting the scan settings or adding more repos</p>
        </div>
      ) : scan?.status === 'done' && filteredIssues.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🔍</div>
          <h3>No matching issues</h3>
          <p>Try clearing some filters</p>
        </div>
      ) : !isRunning ? null : (
        <div className="empty-state" style={{ paddingTop: 40 }}>
          <p style={{ color: 'var(--text-dim)' }}>Scan in progress...</p>
        </div>
      )}
    </div>
  )
}
