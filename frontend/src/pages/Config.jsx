import { useEffect, useState } from 'react'
import { Settings, Key, Check, Eye, EyeOff, ExternalLink, AlertCircle, CheckCircle } from 'lucide-react'
import { configAPI } from '../api'
import './Config.css'

export default function Config() {
  const [token, setToken] = useState('')
  const [currentPreview, setCurrentPreview] = useState('')
  const [hasToken, setHasToken] = useState(false)
  const [showToken, setShowToken] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { load() }, [])

  async function load() {
    const res = await configAPI.get()
    setHasToken(res.data.has_token)
    setCurrentPreview(res.data.token_preview || '')
  }

  async function save() {
    if (!token.trim()) return
    setSaving(true)
    setError('')
    try {
      await configAPI.set(token.trim())
      setHasToken(true)
      setCurrentPreview(`${token.slice(0, 8)}...`)
      setToken('')
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e) {
      setError('Failed to save token')
    }
    setSaving(false)
  }

  async function clear() {
    await configAPI.set('')
    setHasToken(false)
    setCurrentPreview('')
    setToken('')
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Settings</h1>
        <p className="page-sub">Configure your GitHub access token</p>
      </div>

      {/* Token status */}
      <div className={`token-status-banner ${hasToken ? 'status-ok' : 'status-warn'}`}>
        {hasToken
          ? <><CheckCircle size={15} /> Token configured: <span className="mono">{currentPreview}</span></>
          : <><AlertCircle size={15} /> No GitHub token configured. Scans will fail without one.</>
        }
      </div>

      <div className="card config-card">
        <div className="card-title"><Key size={16} /> GitHub Personal Access Token</div>

        <p className="config-desc">
          A GitHub token is required to fetch issues from the GitHub API. Fine-grained tokens
          with <strong>public repositories (read-only)</strong> access are sufficient.
        </p>

        <div className="config-field">
          <label>Token</label>
          <div className="token-input-wrap">
            <input
              className="input"
              type={showToken ? 'text' : 'password'}
              placeholder={hasToken ? 'Enter new token to replace current...' : 'github_pat_...'}
              value={token}
              onChange={e => setToken(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && save()}
            />
            <button className="toggle-vis" onClick={() => setShowToken(s => !s)}>
              {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        {error && (
          <div className="config-error">
            <AlertCircle size={13} /> {error}
          </div>
        )}

        <div className="config-actions">
          <button
            className="btn btn-primary"
            onClick={save}
            disabled={saving || !token.trim()}
          >
            {saving ? <span className="spinner" /> : saved ? <Check size={14} /> : <Key size={14} />}
            {saved ? 'Saved!' : 'Save Token'}
          </button>
          {hasToken && (
            <button className="btn btn-danger" onClick={clear}>
              Clear Token
            </button>
          )}
        </div>
      </div>

      {/* How to get a token */}
      <div className="card config-card" style={{ marginTop: 20 }}>
        <div className="card-title"><Settings size={16} /> How to get a token</div>
        <ol className="token-steps">
          <li>Go to <a href="https://github.com/settings/tokens?type=beta" target="_blank" rel="noopener noreferrer">
            GitHub → Settings → Developer settings → Fine-grained tokens
            <ExternalLink size={11} style={{ display: 'inline', marginLeft: 4 }} />
          </a></li>
          <li>Click <strong>Generate new token</strong></li>
          <li>Set a name like <span className="mono">"gsoc-finder"</span></li>
          <li>Under <strong>Repository access</strong>, select <strong>Public repositories (read-only)</strong></li>
          <li>No extra permissions needed — leave all resource permissions as <em>No access</em></li>
          <li>Click <strong>Generate token</strong> and paste it above</li>
        </ol>
        <div className="token-note">
          <AlertCircle size={13} />
          Your token is stored locally in <span className="mono">config.json</span> next to the backend. Never share it.
        </div>
      </div>

      {/* Rate limit info */}
      <div className="card config-card" style={{ marginTop: 20 }}>
        <div className="card-title">⚡ Rate Limits</div>
        <div className="rate-grid">
          <div className="rate-row">
            <span>Without token</span>
            <span className="mono badge badge-red">60 req/hour</span>
          </div>
          <div className="rate-row">
            <span>With token (authenticated)</span>
            <span className="mono badge badge-green">5,000 req/hour</span>
          </div>
          <div className="rate-row">
            <span>Full scan (5 repos)</span>
            <span className="mono badge badge-yellow">~50–200 requests</span>
          </div>
        </div>
      </div>
    </div>
  )
}
