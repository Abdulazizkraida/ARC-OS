function destination(query) {
  if (typeof query !== 'string') return null;
  const text = query.trim();
  if (!text || text.length > 500) return null;
  try {
    return 'https://search.brave.com/search?q=' + encodeURIComponent(text);
  } catch {
    return null;
  }
}
function secureSite(value) {
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    !/^https:\/\/[^/\s]/i.test(value) ||
    /[\u0000-\u001f\\]/.test(value)
  )
    return null;
  try {
    const u = new URL(value);
    return !u.username && !u.password && u.hostname && u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}
