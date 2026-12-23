export function timeLeft(deadline, now = Date.now()) {
  const remaining = Date.parse(deadline) - now
  if (!Number.isFinite(remaining)) return ''
  if (remaining <= 0) return 'مهلت گذشته'
  if (remaining < 86400000) return 'کمتر از یک روز باقی‌مانده'
  return Math.ceil(remaining / 86400000).toLocaleString('fa-IR') + ' روز باقی‌مانده'
}

export function dashboardModel(data, employer) {
  const owned = new Set(data.my_projects.map(project => project.id))
  const current = data.in_progress.filter(project => owned.has(project.id) === employer)
  const tabs = employer ? ['my_projects', 'in_progress'] : ['in_progress', 'proposals']
  const history = employer ? 'proposals' : 'my_projects'
  if (data[history].length) tabs.push(history)
  const initial = employer ? 'my_projects' : current.length ? 'in_progress' : 'proposals'
  return { current, owned, tabs, initial }
}

export function nextDelivery(projects) {
  const due = project => project.deadline ? Date.parse(project.deadline) : Infinity
  return projects.filter(project => project.status !== 'SUBMITTED')
    .sort((a, b) => due(a) - due(b))[0]
}
