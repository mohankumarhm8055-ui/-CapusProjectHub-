const COVER_PALETTES = [
  { bg1: '#0F172A', bg2: '#312E81', accent: '#818CF8', chip: '#EEF2FF' },
  { bg1: '#0F172A', bg2: '#065F46', accent: '#34D399', chip: '#ECFDF5' },
  { bg1: '#1E1B4B', bg2: '#4338CA', accent: '#A78BFA', chip: '#F5F3FF' },
  { bg1: '#0C4A6E', bg2: '#0369A1', accent: '#38BDF8', chip: '#F0F9FF' },
  { bg1: '#1E293B', bg2: '#334155', accent: '#6658FF', chip: '#EEF2FF' },
]

const AVATAR_PALETTES = [
  { bg: '#EEF2FF', fg: '#4338CA' },
  { bg: '#ECFDF5', fg: '#047857' },
  { bg: '#EFF6FF', fg: '#1D4ED8' },
  { bg: '#F5F3FF', fg: '#6D28D9' },
  { bg: '#FFF7ED', fg: '#C2410C' },
]

function hashSeed(input: string): number {
  let h = 0
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function getProjectCoverFallback(title: string, category = 'Capstone Project'): string {
  const safeTitle = (title || 'Academic Project').trim()
  const safeCategory = (category || 'Academic Capstone').trim().slice(0, 32)
  const palette = COVER_PALETTES[hashSeed(safeTitle + safeCategory) % COVER_PALETTES.length]
  let line1Raw = safeTitle
  let line2Raw = ''
  if (safeTitle.length > 34) {
    const breakIdx = safeTitle.lastIndexOf(' ', 34)
    const splitAt = breakIdx >= 16 ? breakIdx : 34
    line1Raw = safeTitle.slice(0, splitAt).trim()
    line2Raw = safeTitle.slice(splitAt).trim()
    if (line2Raw.length > 34) {
      line2Raw = `${line2Raw.slice(0, 31).trimEnd()}...`
    }
  }
  const line1 = escapeXml(line1Raw)
  const line2 = line2Raw ? escapeXml(line2Raw) : ''

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450" fill="none">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="800" y2="450" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${palette.bg1}"/>
        <stop offset="100%" stop-color="${palette.bg2}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="450" fill="url(#g)"/>
    <circle cx="680" cy="80" r="160" fill="${palette.accent}" fill-opacity="0.14"/>
    <circle cx="110" cy="390" r="140" fill="${palette.accent}" fill-opacity="0.1"/>
    <path d="M0 320H800M0 240H800M220 0V450M580 0V450" stroke="#FFFFFF" stroke-opacity="0.06" stroke-width="1"/>
    <rect x="48" y="48" width="210" height="28" rx="14" fill="#FFFFFF" fill-opacity="0.12"/>
    <text x="64" y="67" fill="#E2E8F0" font-family="Inter,system-ui,sans-serif" font-size="12" font-weight="700" letter-spacing="1">${escapeXml(safeCategory.toUpperCase())}</text>
    <text x="48" y="210" fill="#FFFFFF" font-family="Inter,system-ui,sans-serif" font-size="30" font-weight="800">${line1}</text>
    ${line2 ? `<text x="48" y="250" fill="#CBD5E1" font-family="Inter,system-ui,sans-serif" font-size="26" font-weight="700">${line2}</text>` : ''}
    <rect x="48" y="346" width="132" height="6" rx="3" fill="${palette.accent}"/>
    <text x="48" y="384" fill="#94A3B8" font-family="ui-monospace,SFMono-Regular,monospace" font-size="13" font-weight="600">CAMPUSPROJECTHUB · VERIFIED DOSSIER</text>
  </svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export function getAvatarFallback(name: string): string {
  const clean = (name || 'User').trim()
  const parts = clean.split(/\s+/).filter(Boolean)
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase()
  const palette = AVATAR_PALETTES[hashSeed(clean) % AVATAR_PALETTES.length]

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96" fill="none">
    <rect width="96" height="96" rx="48" fill="${palette.bg}"/>
    <text x="48" y="56" text-anchor="middle" fill="${palette.fg}" font-family="Inter,system-ui,sans-serif" font-size="32" font-weight="700">${escapeXml(initials)}</text>
  </svg>`

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
