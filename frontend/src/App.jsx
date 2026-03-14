import { BrowserRouter, Routes, Route, NavLink, useLocation } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { Search, GitBranch, Clock, Bookmark, Settings, Zap } from 'lucide-react'
import Dashboard from './pages/Dashboard'
import Repos from './pages/Repos'
import Scans from './pages/Scans'
import ScanDetail from './pages/ScanDetail'
import Bookmarks from './pages/Bookmarks'
import Config from './pages/Config'
import './App.css'

function Sidebar() {
  const location = useLocation()
  const navItems = [
    { to: '/', icon: Zap, label: 'Dashboard' },
    { to: '/repos', icon: GitBranch, label: 'Repos' },
    { to: '/scans', icon: Clock, label: 'Scans' },
    { to: '/bookmarks', icon: Bookmark, label: 'Bookmarks' },
    { to: '/settings', icon: Settings, label: 'Settings' },
  ]

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="logo-icon"><Search size={18} /></div>
        <div className="logo-text">
          <span className="logo-title">GSoC</span>
          <span className="logo-sub">Issue Finder</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
          >
            <Icon size={16} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span className="mono" style={{ fontSize: '11px', color: 'var(--text-dimmer)' }}>
          v1.0.0
        </span>
      </div>
    </aside>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="app-layout">
        <Sidebar />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/repos" element={<Repos />} />
            <Route path="/scans" element={<Scans />} />
            <Route path="/scans/:id" element={<ScanDetail />} />
            <Route path="/bookmarks" element={<Bookmarks />} />
            <Route path="/settings" element={<Config />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
