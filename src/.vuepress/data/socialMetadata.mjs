export function albumDescription(frontmatter) {
  const edition = String(frontmatter.edition || frontmatter.pr || '').replace(/^s(\d+)$/i, 'Season $1');
  return [
    edition,
    frontmatter.title,
    frontmatter.narrated_by && 'Narrated by ' + frontmatter.narrated_by,
    frontmatter.scenes?.length && frontmatter.scenes.length + ' scenes',
  ].filter(Boolean).join(' • ');
}
