import { useEffect, useState } from 'react'
import { Bookmark, Trash2, ExternalLink, Edit3, Check, X, Star } from 'lucide-react'
import { bookmarksAPI } from '../api'
import './Bookmarks.css'

const diffClass = (d) => {
  if (!d) return 'badge-gray'
  switch (d.toUpperCase()) {
    case 'EASY': return 'diff-easy'
    case 'MEDIUM': return 'diff-medium'
    case 'MEDIUM-HARD': return 'diff-medium-hard'
    case 'HARD': return 'diff-hard'
    default: return 'badge-gray'
  }
}

function BookmarkRow({ bm, onDelete, onNotesSave }) {
  const [editing, setEditing] = useState(false)
  const [notes, setNotes] = useState(bm.notes || '')

  async function saveNotes() {
    await onNotesSave(bm.id, notes)
    setEditing(false)
  }

  return (
    <div className="bm-row fade-up">
      <div className="bm-top">
        <div className="bm-meta">
          <span className="bm-repo mono">{bm.issue_repo}</span>
          <span className="bm-num mono">#{bm.issue_number}</span>
          {bm.beginner_friendly ? (
            <span className="badge badge-green" style={{ gap: 4, display: 'inline-flex', alignItems: 'center' }}>
              <Star size={9} /> Beginner
            </span>
          ) : null}
        </div>
        <div className="bm-actions">
          <span className={`badge ${diffClass(bm.difficulty)}`}>{bm.difficulty || 'MEDIUM'}</span>
          <span className="bm-score mono">{bm.score}</span>
          <a href={bm.issue_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            <ExternalLink size={12} /> Open
          </a>
          <button className="btn btn-danger btn-sm" onClick={() => onDelete(bm.id)}>
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <a href={bm.issue_url} target="_blank" rel="noopener noreferrer" className="bm-title">
        {bm.issue_title}
      </a>

      <div className="bm-labels">
        {(bm.labels || []).slice(0, 5).map(l => (
          <span key={l} className="label-tag">{l}</span>
        ))}
      </div>

      <div className="bm-notes-section">
        {editing ? (
          <div className="notes-editor">
            <textarea
              className="input notes-input"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add notes about this issue..."
              rows={3}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={saveNotes}>
                <Check size={12} /> Save
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => { setNotes(bm.notes || ''); setEditing(false) }}>
                <X size={12} /> Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="notes-display" onClick={() => setEditing(true)}>
            {notes
              ? <span className="notes-text">{notes}</span>
              : <span className="notes-placeholder"><Edit3 size={11} /> Add notes...</span>
            }
          </div>
        )}
      </div>

      <div className="bm-footer">
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
          Saved {new Date(bm.added_at).toLocaleDateString()}
        </span>
      </div>
    </div>
  )
}

export default function Bookmarks() {
  const [bookmarks, setBookmarks] = useState([])
  const [filter, setFilter] = useState('')
  const [sortBy, setSortBy] = useState('newest')

  useEffect(() => { load() }, [])

  async function load() {
    const res = await bookmarksAPI.list()
    setBookmarks(res.data)
  }

  async function remove(id) {
    await bookmarksAPI.delete(id)
    setBookmarks(b => b.filter(x => x.id !== id))
  }

  async function saveNotes(id, notes) {
    await bookmarksAPI.updateNotes(id, notes)
    setBookmarks(b => b.map(x => x.id === id ? { ...x, notes } : x))
  }

  const filtered = bookmarks
    .filter(b => {
      if (!filter) return true
      const q = filter.toLowerCase()
      return b.issue_title?.toLowerCase().includes(q) || b.issue_repo?.toLowerCase().includes(q)
    })
    .sort((a, b) => {
      if (sortBy === 'newest') return new Date(b.added_at) - new Date(a.added_at)
      if (sortBy === 'score') return b.score - a.score
      if (sortBy === 'beginner') return b.beginner_friendly - a.beginner_friendly
      return 0
    })

  const beginnerCount = bookmarks.filter(b => b.beginner_friendly).length

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Bookmarks</h1>
        <p className="page-sub">Issues you've saved to work on</p>
      </div>

      {bookmarks.length > 0 && (
        <div className="stats-row" style={{ marginBottom: 24 }}>
          <div className="stat-card">
            <div className="stat-value">{bookmarks.length}</div>
            <div className="stat-label">Saved issues</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{beginnerCount}</div>
            <div className="stat-label">Beginner friendly</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">
              {bookmarks.length > 0 ? Math.round(bookmarks.reduce((s, b) => s + b.score, 0) / bookmarks.length) : 0}
            </div>
            <div className="stat-label">Avg score</div>
          </div>
        </div>
      )}

      {bookmarks.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">🔖</div>
          <h3>No bookmarks yet</h3>
          <p>Click the bookmark icon on any issue while browsing a scan to save it here</p>
        </div>
      ) : (
        <>
          <div className="bm-filter-bar">
            <input
              className="input"
              style={{ flex: 1 }}
              placeholder="Search bookmarks..."
              value={filter}
              onChange={e => setFilter(e.target.value)}
            />
            <select className="input" style={{ width: 'auto', minWidth: 140 }} value={sortBy} onChange={e => setSortBy(e.target.value)}>
              <option value="newest">Sort: Newest</option>
              <option value="score">Sort: Score</option>
              <option value="beginner">Sort: Beginner first</option>
            </select>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-dimmer)', whiteSpace: 'nowrap' }}>
              {filtered.length}/{bookmarks.length}
            </span>
          </div>

          <div className="bm-list">
            {filtered.map(bm => (
              <BookmarkRow key={bm.id} bm={bm} onDelete={remove} onNotesSave={saveNotes} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
