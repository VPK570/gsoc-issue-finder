import axios from 'axios'

const api = axios.create({ baseURL: '/api' })

export const configAPI = {
  get: () => api.get('/config'),
  set: (token) => api.post('/config', { token }),
}

export const reposAPI = {
  list: () => api.get('/repos'),
  add: (url) => api.post('/repos', { url }),
  delete: (id) => api.delete(`/repos/${id}`),
  toggle: (id, active) => api.post(`/repos/${id}/toggle`, { active }),
}

export const scansAPI = {
  list: () => api.get('/scans'),
  create: (data) => api.post('/scans', data),
  get: (id) => api.get(`/scans/${id}`),
  refresh: (id) => api.post(`/scans/${id}/refresh`),
  delete: (id) => api.delete(`/scans/${id}`),
  progress: (id) => api.get(`/scans/${id}/progress`),
  issues: (id, params) => api.get(`/scans/${id}/issues`, { params }),
}

export const bookmarksAPI = {
  list: () => api.get('/bookmarks'),
  add: (data) => api.post('/bookmarks', data),
  delete: (id) => api.delete(`/bookmarks/${id}`),
  updateNotes: (id, notes) => api.patch(`/bookmarks/${id}/notes`, { notes }),
}
