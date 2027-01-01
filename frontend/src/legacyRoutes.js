// Old action URLs only navigate. State changes still require explicit confirmation.
export function destination(path) {
  const file = /^\/(dashboard\/messages|submissions)\/(\d+)\/attachment\/?$/.exec(path)
  if (file) return '/api/' + file[1] + '/' + file[2] + '/attachment/'
  const reset = /^\/password-reset\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)\/?$/.exec(path)
  if (reset) return '/password-reset/#' + reset[1] + '/' + reset[2]
  if (/^\/switch-role\/?$/.test(path)) return '/select-role/'
  const publish = /^\/projects\/(\d+)\/publish\/?$/.exec(path)
  if (publish) return '/dashboard/?tab=my_projects&subtab=draft#entry-' + publish[1]
  const proposal = /^\/proposals\/(\d+)\/(withdraw|review)\/?$/.exec(path)
  if (proposal) return '/dashboard/?' + (proposal[2] === 'review'
    ? 'section=announcements#review-' : 'tab=proposals#entry-') + proposal[1]
  return null
}
