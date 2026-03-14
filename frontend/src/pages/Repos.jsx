import { useEffect, useState } from 'react'
import { GitBranch, Plus, Trash2, ToggleLeft, ToggleRight, ExternalLink, AlertCircle } from 'lucide-react'
import { reposAPI } from '../api'
import './Repos.css'

const PRESETS = [
  'invesalius/invesalius3',
  'ruxailab/RUXAILAB',
  'learning-unlimited/ESP-Website',
  'Submitty/Submitty',
  'neuroinformatics-unit/movement',
  'scikit-learn/scikit-learn',
  'numpy/numpy',
  'pandas-dev/pandas',
  'astropy/astropy',
  'mozilla/bedrock',
]

export default function Repos() {
  const [repos, setRepos] = useState([])
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    const res = await reposAPI.list()
    setRepos(res.data)
  }

  async function add(url) {
    if (!url.trim()) return
    setError('')
    setLoading(true)
    try {
      await reposAPI.add(url.trim())
      setInput('')
      await load()
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to add repo')
    }
    setLoading(false)
  }

  async function remove(id) {
    await reposAPI.delete(id)
    setRepos(r => r.filter(x => x.id !== id))
  }

  async function toggle(repo) {
    await reposAPI.toggle(repo.id, !repo.active)
    setRepos(r => r.map(x => x.id === repo.id ? { ...x, active: x.active ? 0 : 1 } : x))
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Repos</h1>
        <p className="page-sub">Manage repositories to scan for issues</p>
      </div>

      {/* Add repo */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title"><Plus size={16} /> Add Repository</div>
        <div className="add-row">
          <input
            className="input"
            placeholder="owner/repo  or  https://github.com/owner/repo"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && add(input)}
          />
          <button className="btn btn-primary" onClick={() => add(input)} disabled={loading || !input.trim()}>
            {loading ? <span className="spinner" /> : <Plus size={14} />}
            Add
          </button>
        </div>
        {error && (
          <div className="repo-error">
            <AlertCircle size={13} /> {error}
          </div>
        )}

        {/* Presets */}
        <div className="presets-section">
          <div className="presets-label">Quick add GSoC-friendly repos</div>
          <div className="presets-list">
            {PRESETS.filter(p => !repos.find(r => r.url === p)).map(p => (
              <button key={p} className="preset-chip" onClick={() => add(p)}>
                <Plus size={10} /> {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Repo list */}
      {repos.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📦</div>
          <h3>No repos yet</h3>
          <p>Add a GitHub repository above to start finding issues</p>
        </div>
      ) : (
        <div className="repo-list">
          <div className="repo-list-header">
            <span>{repos.length} repo{repos.length !== 1 ? 's' : ''}</span>
            <span>{repos.filter(r => r.active).length} active</span>
          </div>
          {repos.map(repo => (
            <div key={repo.id} className={`repo-row ${!repo.active ? 'repo-inactive' : ''}`}>
              <div className="repo-left">
                <GitBranch size={14} className="repo-icon" />
                <div>
                  <span className="repo-url mono">{repo.url}</span>
                  <div className="repo-added">Added {new Date(repo.added_at).toLocaleDateString()}</div>
                </div>
              </div>
              <div className="repo-actions">
                <span className={`badge ${repo.active ? 'badge-green' : 'badge-gray'}`}>
                  {repo.active ? 'active' : 'paused'}
                </span>
                <a
                  href={`https://github.com/${repo.url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  <ExternalLink size={12} />
                </a>
                <button className="btn btn-ghost btn-sm" onClick={() => toggle(repo)} title={repo.active ? 'Pause' : 'Resume'}>
                  {repo.active ? <ToggleRight size={15} style={{ color: 'var(--green)' }} /> : <ToggleLeft size={15} />}
                </button>
                <button className="btn btn-danger btn-sm" onClick={() => remove(repo.id)}>
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
