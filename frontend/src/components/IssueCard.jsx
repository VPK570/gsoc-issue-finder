import { ExternalLink, Bookmark, BookmarkCheck, Star, MessageSquare } from 'lucide-react'
import { useState } from 'react'
import { bookmarksAPI } from '../api'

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

export default function IssueCard({ issue, bookmarkedUrls = new Set(), onBookmarkChange }) {
  const [loading, setLoading] = useState(false)
  const isBookmarked = bookmarkedUrls.has(issue.url || issue.issue_url)

  const handleBookmark = async (e) => {
    e.preventDefault()
    if (loading) return
    setLoading(true)
    try {
      if (isBookmarked) {
        // find bookmark id from parent — or just call a remove
        if (onBookmarkChange) onBookmarkChange('remove', issue.url || issue.issue_url)
      } else {
        await bookmarksAPI.add({
          issue_url: issue.url || issue.issue_url,
          issue_title: issue.title || issue.issue_title,
          issue_repo: issue.repo || issue.issue_repo,
          issue_number: issue.number || issue.issue_number,
          difficulty: issue.difficulty,
          score: issue.score,
          beginner_friendly: issue.beginner_friendly,
          labels: issue.labels || [],
        })
        if (onBookmarkChange) onBookmarkChange('add', issue.url || issue.issue_url)
      }
    } catch (err) {
      console.error(err)
    }
    setLoading(false)
  }

  const url = issue.url || issue.issue_url
  const title = issue.title || issue.issue_title
  const repo = issue.repo || issue.issue_repo
  const number = issue.number || issue.issue_number
  const labels = issue.labels || []

  return (
    <div className="issue-card fade-up">
      <div className="issue-card-header">
        <div className="issue-meta">
          <span className="issue-repo mono">{repo}</span>
          <span className="issue-num mono">#{number}</span>
          {issue.beginner_friendly ? (
            <span className="badge badge-green" style={{ gap: 4, display: 'inline-flex', alignItems: 'center' }}>
              <Star size={9} /> Beginner
            </span>
          ) : null}
        </div>
        <div className="issue-actions">
          <span className={`badge ${diffClass(issue.difficulty)}`}>{issue.difficulty || 'MEDIUM'}</span>
          <span className="issue-score mono">{issue.score}</span>
          <button className={`bookmark-btn ${isBookmarked ? 'bookmarked' : ''}`} onClick={handleBookmark} disabled={loading}>
            {loading ? <span className="spinner" style={{ width: 14, height: 14 }} /> :
              isBookmarked ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
          </button>
        </div>
      </div>

      <a href={url} target="_blank" rel="noopener noreferrer" className="issue-title">
        {title}
      </a>

      <div className="issue-footer">
        <div className="issue-labels">
          {labels.slice(0, 4).map(l => (
            <span key={l} className="label-tag">{l}</span>
          ))}
          {labels.length > 4 && <span className="label-tag label-more">+{labels.length - 4}</span>}
        </div>
        <div className="issue-stats">
          {issue.comments > 0 && (
            <span className="issue-stat"><MessageSquare size={11} /> {issue.comments}</span>
          )}
          <span className="issue-stat">{issue.days_old}d old</span>
          <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            <ExternalLink size={12} /> Open
          </a>
        </div>
      </div>
    </div>
  )
}
