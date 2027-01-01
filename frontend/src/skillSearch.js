export const normalize = text => text.trim().toLowerCase().replaceAll('ي', 'ی').replaceAll('ك', 'ک').replace(/[\s‌]+/g, ' ')

export function filterGroups(groups, query) {
  const term = normalize(query)
  if (!term) return groups
  return groups.flatMap(group => {
    if (normalize(group.name).includes(term)) return [group]
    const skills = group.skills.filter(skill => normalize(skill).includes(term))
    return skills.length ? [{ ...group, skills }] : []
  })
}
