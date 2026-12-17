import dns from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { URL } from 'node:url'
import type { EvidenceVerificationStatus, IVerificationDetails, VerificationMethod } from './intelligence.types.js'

export interface VerifiedHttpResponse {
  statusCode: number
  headers: Record<string, string | string[] | undefined>
  bodyText: string
  finalUrl: string
  responseTimeMs: number
  redirectCount: number
}

export interface VerifierNetworkAdapter {
  lookupAll?: (hostname: string) => Promise<Array<{ address: string; family: 4 | 6 }>>
  sendRequest?: (params: {
    url: URL
    resolvedAddress: string
    resolvedFamily: 4 | 6
    method: 'GET' | 'HEAD'
    headers: Record<string, string>
    timeoutMs: number
    maxBytes: number
  }) => Promise<{
    statusCode: number
    headers: Record<string, string | string[] | undefined>
    bodyText: string
  }>
}

const RESTRICTED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
  '169.254.170.2',
  '100.100.100.200',
  '0.0.0.0',
  '::',
  '::1',
])

const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443'])
const DEFAULT_TIMEOUT_MS = 6000
const DEFAULT_MAX_BYTES = 64 * 1024
const MAX_REDIRECTS = 3

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  let acc = 0
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null
    const num = Number(part)
    if (num < 0 || num > 255) return null
    acc = (acc << 8) + num
  }
  return acc >>> 0
}

function isRestrictedIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip)
  if (n === null) return true
  const inRange = (cidrBase: string, prefixBits: number): boolean => {
    const base = ipv4ToInt(cidrBase)
    if (base === null) return false
    const mask = prefixBits === 0 ? 0 : (~((1 << (32 - prefixBits)) - 1) >>> 0)
    return (n & mask) === (base & mask)
  }

  return (
    inRange('0.0.0.0', 8) || // Current network / unspecified
    inRange('10.0.0.0', 8) || // RFC 1918 private
    inRange('100.64.0.0', 10) || // CGNAT shared space (RFC 6598)
    inRange('127.0.0.0', 8) || // Loopback
    inRange('169.254.0.0', 16) || // Link-local / Cloud metadata (AWS/GCP/Azure)
    inRange('172.16.0.0', 12) || // RFC 1918 private
    inRange('192.0.0.0', 24) || // IETF protocol assignments
    inRange('192.0.2.0', 24) || // TEST-NET-1
    inRange('192.88.99.0', 24) || // 6to4 relay
    inRange('192.168.0.0', 16) || // RFC 1918 private
    inRange('198.18.0.0', 15) || // Benchmark testing
    inRange('198.51.100.0', 24) || // TEST-NET-2
    inRange('203.0.113.0', 24) || // TEST-NET-3
    inRange('224.0.0.0', 4) || // Multicast
    inRange('240.0.0.0', 4) // Reserved / broadcast
  )
}

export function isPrivateOrRestrictedIp(rawIp: string): boolean {
  const cleaned = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase()
  const ipVersion = net.isIP(cleaned)
  if (ipVersion === 0) return true
  if (ipVersion === 4) return isRestrictedIpv4(cleaned)

  // IPv6 inspection + IPv4-mapped IPv6 extraction
  if (cleaned === '::' || cleaned === '::1') return true
  if (cleaned.startsWith('::ffff:')) {
    const mapped = cleaned.slice('::ffff:'.length)
    if (net.isIP(mapped) === 4) return isRestrictedIpv4(mapped)
    // Handle hex-encoded ::ffff:7f00:1 forms conservatively
    const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16)
      const lo = parseInt(hexMatch[2], 16)
      const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`
      return isRestrictedIpv4(ipv4)
    }
    return true
  }
  // ULA fc00::/7 (fc.. or fd..), link-local fe80::/10 (fe8..fea..feb..), multicast ff00::/8
  if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true
  if (cleaned.startsWith('fe8') || cleaned.startsWith('fe9') || cleaned.startsWith('fea') || cleaned.startsWith('feb')) {
    return true
  }
  if (cleaned.startsWith('ff')) return true
  // Discard/doc prefixes 100::/64 or 2001:db8::/32
  if (cleaned.startsWith('2001:db8:') || cleaned.startsWith('100::')) return true

  return false
}

export function validateExternalUrlSyntax(rawUrl: string): {
  valid: boolean
  parsed?: URL
  errorCode?: string
  errorMessage?: string
} {
  const trimmed = (rawUrl || '').trim()
  if (!trimmed) {
    return { valid: false, errorCode: 'EMPTY_URL', errorMessage: 'URL is empty.' }
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { valid: false, errorCode: 'INVALID_URL_SYNTAX', errorMessage: 'Malformed URL syntax.' }
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      errorCode: 'UNSAFE_PROTOCOL',
      errorMessage: `Protocol "${parsed.protocol}" is blocked. Only http:// or https:// URLs are permitted.`,
    }
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      errorCode: 'CREDENTIALS_IN_URL_BLOCKED',
      errorMessage: 'URLs containing embedded credentials are blocked for security.',
    }
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    !host ||
    RESTRICTED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return {
      valid: false,
      errorCode: 'SSRF_RESTRICTED_HOST',
      errorMessage: `Hostname "${host}" resolves to a local, internal, or metadata network target and is blocked.`,
    }
  }

  if (!ALLOWED_PORTS.has(parsed.port)) {
    return {
      valid: false,
      errorCode: 'UNSUPPORTED_PORT',
      errorMessage: `Port ${parsed.port} is restricted by verification security policy (allowed: 80, 443, 8080, 8443).`,
    }
  }

  if (net.isIP(host) !== 0 && isPrivateOrRestrictedIp(host)) {
    return {
      valid: false,
      errorCode: 'SSRF_PRIVATE_IP',
      errorMessage: `IP address "${host}" belongs to a private, loopback, or cloud metadata range and is blocked.`,
    }
  }

  if (net.isIP(host) === 0 && !host.includes('.')) {
    return {
      valid: false,
      errorCode: 'SSRF_SINGLE_LABEL_HOST',
      errorMessage: `Single-label internal hostnames ("${host}") are blocked.`,
    }
  }

  return { valid: true, parsed }
}

const defaultLookupAll = async (hostname: string): Promise<Array<{ address: string; family: 4 | 6 }>> => {
  const results = await dns.lookup(hostname, { all: true, verbatim: true })
  return results.map((r) => ({ address: r.address, family: r.family === 6 ? 6 : 4 }))
}

const defaultSendRequest: NonNullable<VerifierNetworkAdapter['sendRequest']> = (params) => {
  return new Promise((resolve, reject) => {
    const client = params.url.protocol === 'https:' ? https : http
    const port = params.url.port
      ? Number(params.url.port)
      : params.url.protocol === 'https:'
      ? 443
      : 80

    // Pin socket to resolved public IP so DNS rebinding between check & connect cannot occur
    const req = client.request(
      {
        protocol: params.url.protocol,
        hostname: params.url.hostname,
        host: params.url.hostname,
        port,
        path: `${params.url.pathname}${params.url.search}`,
        method: params.method,
        headers: {
          ...params.headers,
          Host: params.url.host,
        },
        lookup: (_hostname, _options, cb) => {
          cb(null, params.resolvedAddress, params.resolvedFamily)
        },
      },
      (res) => {
        const chunks: Buffer[] = []
        let bytesRead = 0
        let truncated = false

        res.on('data', (chunk: Buffer) => {
          if (truncated) return
          const remaining = params.maxBytes - bytesRead
          if (remaining <= 0) {
            truncated = true
            res.destroy()
            return
          }
          if (chunk.length > remaining) {
            chunks.push(chunk.subarray(0, remaining))
            bytesRead += remaining
            truncated = true
            res.destroy()
          } else {
            chunks.push(chunk)
            bytesRead += chunk.length
          }
        })

        const finish = () => {
          resolve({
            statusCode: res.statusCode || 0,
            headers: res.headers as Record<string, string | string[] | undefined>,
            bodyText: Buffer.concat(chunks).toString('utf8'),
          })
        }

        res.on('end', finish)
        res.on('close', finish)
        res.on('error', (err) => {
          if (truncated) {
            finish()
          } else {
            reject(err)
          }
        })
      }
    )

    req.setTimeout(params.timeoutMs, () => {
      req.destroy(Object.assign(new Error('Verification request timed out.'), { code: 'ETIMEDOUT' }))
    })
    req.on('error', reject)
    req.end()
  })
}

export class SsrfBlockedError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
    this.name = 'SsrfBlockedError'
  }
}

export async function ssrfSafeFetch(
  targetUrl: string,
  options?: {
    method?: 'GET' | 'HEAD'
    headers?: Record<string, string>
    timeoutMs?: number
    maxBytes?: number
    maxRedirects?: number
    adapter?: VerifierNetworkAdapter
  }
): Promise<VerifiedHttpResponse> {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_BYTES
  const maxRedirects = options?.maxRedirects ?? MAX_REDIRECTS
  const lookupAll = options?.adapter?.lookupAll ?? defaultLookupAll
  const sendRequest = options?.adapter?.sendRequest ?? defaultSendRequest
  const startTime = Date.now()

  let currentUrl = targetUrl
  let redirectCount = 0

  while (true) {
    const syntax = validateExternalUrlSyntax(currentUrl)
    if (!syntax.valid || !syntax.parsed) {
      throw new SsrfBlockedError(syntax.errorCode || 'SSRF_BLOCKED', syntax.errorMessage || 'Invalid URL.')
    }

    const host = syntax.parsed.hostname.replace(/^\[|\]$/g, '')
    let resolved: Array<{ address: string; family: 4 | 6 }>
    if (net.isIP(host) !== 0) {
      resolved = [{ address: host, family: net.isIP(host) === 6 ? 6 : 4 }]
    } else {
      try {
        resolved = await lookupAll(host)
      } catch (err: any) {
        throw Object.assign(
          new Error(`DNS lookup failed for "${host}": ${err?.message || 'Host not found'}`),
          { code: 'DNS_FAILED' }
        )
      }
    }

    if (!resolved || resolved.length === 0) {
      throw Object.assign(new Error(`No DNS records resolved for "${host}".`), { code: 'DNS_FAILED' })
    }

    for (const addr of resolved) {
      if (isPrivateOrRestrictedIp(addr.address)) {
        throw new SsrfBlockedError(
          redirectCount > 0 ? 'SSRF_REDIRECT_PRIVATE_IP' : 'SSRF_DNS_PRIVATE_IP',
          `Resolved IP address (${addr.address}) for "${host}" is in a private, loopback, or cloud metadata range.`
        )
      }
    }

    const chosen = resolved[0]
    const rawRes = await sendRequest({
      url: syntax.parsed,
      resolvedAddress: chosen.address,
      resolvedFamily: chosen.family,
      method: options?.method || 'GET',
      headers: {
        'User-Agent': 'CampusProjectHub-EvidenceVerifier/2.0',
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
        ...(options?.headers || {}),
      },
      timeoutMs,
      maxBytes,
    })

    if (
      rawRes.statusCode >= 300 &&
      rawRes.statusCode < 400 &&
      rawRes.headers.location
    ) {
      if (redirectCount >= maxRedirects) {
        throw Object.assign(new Error(`Exceeded maximum redirect limit (${maxRedirects}).`), {
          code: 'TOO_MANY_REDIRECTS',
        })
      }
      const rawLocation = Array.isArray(rawRes.headers.location)
        ? rawRes.headers.location[0]
        : rawRes.headers.location
      let nextParsed: URL
      try {
        nextParsed = new URL(rawLocation, syntax.parsed)
      } catch {
        throw new SsrfBlockedError('SSRF_INVALID_REDIRECT', 'Redirect Location header was invalid.')
      }
      const redirectSyntax = validateExternalUrlSyntax(nextParsed.toString())
      if (!redirectSyntax.valid) {
        throw new SsrfBlockedError(
          'SSRF_REDIRECT_BLOCKED',
          `Redirect target rejected by SSRF guard: ${redirectSyntax.errorMessage}`
        )
      }
      currentUrl = nextParsed.toString()
      redirectCount++
      continue
    }

    return {
      statusCode: rawRes.statusCode,
      headers: rawRes.headers,
      bodyText: rawRes.bodyText,
      finalUrl: currentUrl,
      responseTimeMs: Date.now() - startTime,
      redirectCount,
    }
  }
}

export function parseGitHubRepoUrl(rawUrl: string): {
  valid: boolean
  owner?: string
  repo?: string
  canonicalUrl?: string
  reason?: string
} {
  const syntax = validateExternalUrlSyntax(rawUrl)
  if (!syntax.valid || !syntax.parsed) {
    return { valid: false, reason: syntax.errorMessage || 'Invalid URL' }
  }
  const host = syntax.parsed.hostname.toLowerCase()
  if (host !== 'github.com' && host !== 'www.github.com') {
    return {
      valid: false,
      reason: 'Source code evidence URL must point to a repository on github.com.',
    }
  }
  const parts = syntax.parsed.pathname
    .replace(/\.git$/i, '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)

  if (parts.length < 2) {
    return {
      valid: false,
      reason: 'Provide a full GitHub repository URL in the format https://github.com/<owner>/<repository>.',
    }
  }

  const [owner, repo] = parts
  const validSlug = /^[A-Za-z0-9_.-]+$/
  if (!validSlug.test(owner) || !validSlug.test(repo)) {
    return { valid: false, reason: 'GitHub owner or repository name contains invalid characters.' }
  }

  return {
    valid: true,
    owner,
    repo,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  }
}

export interface EvidenceProbeResult {
  status: EvidenceVerificationStatus
  method: VerificationMethod
  details: IVerificationDetails
  ssrfBlockedReason?: string
}

export async function verifyGitHubRepositoryUrl(
  rawUrl: string,
  adapter?: VerifierNetworkAdapter
): Promise<EvidenceProbeResult> {
  const parsed = parseGitHubRepoUrl(rawUrl)
  if (!parsed.valid || !parsed.owner || !parsed.repo) {
    return {
      status: 'FAILED',
      method: 'SYNTACTIC_URL',
      details: {
        summary: parsed.reason || 'Invalid GitHub repository URL.',
        syntacticValid: false,
        externalAttempted: false,
        errorCode: 'INVALID_GITHUB_URL',
      },
    }
  }

  const disclaimers = [
    'Repository metadata verifies public GitHub visibility only; it does not prove student ownership or commit authorship without guide inspection.',
  ]

  try {
    const repoApiUrl = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`
    const res = await ssrfSafeFetch(repoApiUrl, {
      headers: { Accept: 'application/vnd.github+json' },
      adapter,
    })

    if (res.statusCode === 200) {
      let meta: Record<string, any> = {}
      try {
        meta = JSON.parse(res.bodyText || '{}')
      } catch {
        meta = {}
      }

      // Non-blocking checks for README & latest commit metadata
      let hasReadme: boolean | undefined
      let latestCommitDate: string | undefined
      let latestCommitSha: string | undefined

      try {
        const readmeRes = await ssrfSafeFetch(
          `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/readme`,
          { headers: { Accept: 'application/vnd.github+json' }, adapter }
        )
        hasReadme = readmeRes.statusCode === 200
      } catch {
        hasReadme = undefined
      }

      try {
        const commitRes = await ssrfSafeFetch(
          `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits?per_page=1`,
          { headers: { Accept: 'application/vnd.github+json' }, adapter }
        )
        if (commitRes.statusCode === 200) {
          const commits = JSON.parse(commitRes.bodyText || '[]')
          if (Array.isArray(commits) && commits[0]) {
            latestCommitSha = String(commits[0].sha || '').slice(0, 7) || undefined
            latestCommitDate = commits[0]?.commit?.committer?.date || commits[0]?.commit?.author?.date
          }
        }
      } catch {
        // Optional commit metadata lookup
      }

      return {
        status: 'VERIFIED',
        method: 'GITHUB_API_INSPECTION',
        details: {
          summary: `Verified public GitHub repository "${meta.full_name || `${parsed.owner}/${parsed.repo}`}" (default branch: ${meta.default_branch || 'unknown'}${hasReadme ? ', README present' : ''}).`,
          syntacticValid: true,
          externalAttempted: true,
          httpStatus: res.statusCode,
          finalUrl: parsed.canonicalUrl,
          responseTimeMs: res.responseTimeMs,
          contentType: String(res.headers['content-type'] || ''),
          metadata: {
            fullName: meta.full_name || `${parsed.owner}/${parsed.repo}`,
            defaultBranch: meta.default_branch,
            primaryLanguage: meta.language || null,
            visibility: meta.private ? 'private' : 'public',
            pushedAt: meta.pushed_at,
            hasReadme,
            latestCommitDate,
            latestCommitSha,
            openIssuesCount: meta.open_issues_count,
          },
          disclaimers,
        },
      }
    }

    if (res.statusCode === 403 || res.statusCode === 429) {
      return {
        status: 'NEEDS_REVIEW',
        method: 'GITHUB_API_INSPECTION',
        details: {
          summary: `GitHub API returned HTTP ${res.statusCode} (rate-limited or restricted). Syntax is valid; faculty guide should inspect the repository link manually.`,
          syntacticValid: true,
          externalAttempted: true,
          httpStatus: res.statusCode,
          finalUrl: parsed.canonicalUrl,
          responseTimeMs: res.responseTimeMs,
          disclaimers,
          errorCode: 'GITHUB_RATE_LIMITED_OR_FORBIDDEN',
        },
      }
    }

    return {
      status: 'FAILED',
      method: 'GITHUB_API_INSPECTION',
      details: {
        summary: `GitHub repository returned HTTP ${res.statusCode}. Repository may not exist or may be private (if private, request faculty manual verification).`,
        syntacticValid: true,
        externalAttempted: true,
        httpStatus: res.statusCode,
        finalUrl: parsed.canonicalUrl,
        responseTimeMs: res.responseTimeMs,
        disclaimers,
        errorCode: res.statusCode === 404 ? 'GITHUB_REPO_NOT_FOUND_OR_PRIVATE' : 'GITHUB_UNAVAILABLE',
      },
    }
  } catch (err: any) {
    if (err instanceof SsrfBlockedError) {
      return {
        status: 'FAILED',
        method: 'SYNTACTIC_URL',
        ssrfBlockedReason: err.message,
        details: {
          summary: err.message,
          syntacticValid: false,
          externalAttempted: false,
          errorCode: err.code,
          disclaimers,
        },
      }
    }

    return {
      status: 'NEEDS_REVIEW',
      method: 'GITHUB_API_INSPECTION',
      details: {
        summary: `Unable to reach GitHub API during automated verification (${err?.message || 'network unavailable'}). Syntax is valid; re-run verification or request faculty manual review.`,
        syntacticValid: true,
        externalAttempted: true,
        errorCode: err?.code || 'EXTERNAL_UNREACHABLE',
        disclaimers,
      },
    }
  }
}

export async function verifyFrontendDeploymentUrl(
  rawUrl: string,
  adapter?: VerifierNetworkAdapter
): Promise<EvidenceProbeResult> {
  const syntax = validateExternalUrlSyntax(rawUrl)
  if (!syntax.valid || !syntax.parsed) {
    return {
      status: 'FAILED',
      method: 'SYNTACTIC_URL',
      ssrfBlockedReason: syntax.errorCode?.startsWith('SSRF') ? syntax.errorMessage : undefined,
      details: {
        summary: syntax.errorMessage || 'Invalid frontend deployment URL.',
        syntacticValid: false,
        externalAttempted: false,
        errorCode: syntax.errorCode || 'INVALID_URL',
      },
    }
  }

  const disclaimers = [
    'HTTP reachability confirms the deployment responds over HTTPS/HTTP; it does not verify functional UI behavior across all user flows.',
  ]

  try {
    const res = await ssrfSafeFetch(syntax.parsed.toString(), {
      method: 'GET',
      adapter,
    })

    const ct = String(res.headers['content-type'] || '')
    if (res.statusCode >= 200 && res.statusCode < 400) {
      return {
        status: 'VERIFIED',
        method: 'HTTP_LIVE_PROBE',
        details: {
          summary: `Frontend deployment responded with HTTP ${res.statusCode} in ${res.responseTimeMs}ms.`,
          syntacticValid: true,
          externalAttempted: true,
          httpStatus: res.statusCode,
          finalUrl: res.finalUrl,
          responseTimeMs: res.responseTimeMs,
          contentType: ct,
          metadata: {
            redirectCount: res.redirectCount,
            looksHtmlApp: ct.toLowerCase().includes('text/html') || /<html|<div/i.test(res.bodyText),
          },
          disclaimers,
        },
      }
    }

    if (res.statusCode === 401 || res.statusCode === 403) {
      return {
        status: 'NEEDS_REVIEW',
        method: 'HTTP_LIVE_PROBE',
        details: {
          summary: `Frontend deployment responded with HTTP ${res.statusCode} (authentication or access protection enabled). Faculty manual verification required.`,
          syntacticValid: true,
          externalAttempted: true,
          httpStatus: res.statusCode,
          finalUrl: res.finalUrl,
          responseTimeMs: res.responseTimeMs,
          contentType: ct,
          disclaimers,
          errorCode: 'ACCESS_RESTRICTED',
        },
      }
    }

    return {
      status: 'FAILED',
      method: 'HTTP_LIVE_PROBE',
      details: {
        summary: `Frontend deployment returned HTTP ${res.statusCode} and appears unavailable.`,
        syntacticValid: true,
        externalAttempted: true,
        httpStatus: res.statusCode,
        finalUrl: res.finalUrl,
        responseTimeMs: res.responseTimeMs,
        contentType: ct,
        disclaimers,
        errorCode: 'DEPLOYMENT_HTTP_ERROR',
      },
    }
  } catch (err: any) {
    if (err instanceof SsrfBlockedError) {
      return {
        status: 'FAILED',
        method: 'SYNTACTIC_URL',
        ssrfBlockedReason: err.message,
        details: {
          summary: err.message,
          syntacticValid: false,
          externalAttempted: false,
          errorCode: err.code,
          disclaimers,
        },
      }
    }

    return {
      status: 'FAILED',
      method: 'HTTP_LIVE_PROBE',
      details: {
        summary: `Frontend deployment could not be reached (${err?.message || 'connection failed'}).`,
        syntacticValid: true,
        externalAttempted: true,
        errorCode: err?.code || 'UNREACHABLE',
        disclaimers,
      },
    }
  }
}

export async function verifyBackendDeploymentUrl(
  rawUrl: string,
  adapter?: VerifierNetworkAdapter
): Promise<EvidenceProbeResult> {
  const syntax = validateExternalUrlSyntax(rawUrl)
  if (!syntax.valid || !syntax.parsed) {
    return {
      status: 'FAILED',
      method: 'SYNTACTIC_URL',
      ssrfBlockedReason: syntax.errorCode?.startsWith('SSRF') ? syntax.errorMessage : undefined,
      details: {
        summary: syntax.errorMessage || 'Invalid backend deployment URL.',
        syntacticValid: false,
        externalAttempted: false,
        errorCode: syntax.errorCode || 'INVALID_URL',
      },
    }
  }

  const disclaimers = [
    'Health endpoint verification checks API availability and reported service health; full API security and business logic require review.',
  ]

  const baseTarget = syntax.parsed.toString().replace(/\/$/, '')
  const candidates = /\/health$/i.test(syntax.parsed.pathname)
    ? [syntax.parsed.toString()]
    : [`${baseTarget}/health`, syntax.parsed.toString()]

  try {
    let lastRes: VerifiedHttpResponse | null = null
    for (const candidateUrl of candidates) {
      const res = await ssrfSafeFetch(candidateUrl, { method: 'GET', adapter })
      lastRes = res

      const ct = String(res.headers['content-type'] || '')
      let healthJson: Record<string, any> | null = null
      if (ct.toLowerCase().includes('application/json') || res.bodyText.trim().startsWith('{')) {
        try {
          healthJson = JSON.parse(res.bodyText)
        } catch {
          healthJson = null
        }
      }

      if (res.statusCode >= 200 && res.statusCode < 300) {
        const reportedStatus = String(healthJson?.status || '').toLowerCase()
        const isDegradedOrDown = reportedStatus === 'unavailable' || reportedStatus === 'error'
        return {
          status: isDegradedOrDown ? 'NEEDS_REVIEW' : 'VERIFIED',
          method: 'HTTP_HEALTH_PROBE',
          details: {
            summary: `Backend endpoint responded with HTTP ${res.statusCode} at ${res.finalUrl}${healthJson?.status ? ` (reported status: ${healthJson.status})` : ''}.`,
            syntacticValid: true,
            externalAttempted: true,
            httpStatus: res.statusCode,
            finalUrl: res.finalUrl,
            responseTimeMs: res.responseTimeMs,
            contentType: ct,
            metadata: {
              probedHealthEndpoint: candidateUrl.endsWith('/health'),
              reportedHealthStatus: healthJson?.status || null,
              serviceName: typeof healthJson?.service === 'string' ? healthJson.service : null,
            },
            disclaimers,
          },
        }
      }

      if (res.statusCode !== 404) {
        break
      }
    }

    if (lastRes && (lastRes.statusCode === 401 || lastRes.statusCode === 403)) {
      return {
        status: 'NEEDS_REVIEW',
        method: 'HTTP_HEALTH_PROBE',
        details: {
          summary: `Backend service responded with HTTP ${lastRes.statusCode} (authentication required at root/health). Guide manual verification required.`,
          syntacticValid: true,
          externalAttempted: true,
          httpStatus: lastRes.statusCode,
          finalUrl: lastRes.finalUrl,
          responseTimeMs: lastRes.responseTimeMs,
          disclaimers,
          errorCode: 'BACKEND_AUTH_REQUIRED',
        },
      }
    }

    return {
      status: 'FAILED',
      method: 'HTTP_HEALTH_PROBE',
      details: {
        summary: `Backend endpoint returned HTTP ${lastRes?.statusCode ?? 0} and did not pass health verification.`,
        syntacticValid: true,
        externalAttempted: true,
        httpStatus: lastRes?.statusCode,
        finalUrl: lastRes?.finalUrl,
        responseTimeMs: lastRes?.responseTimeMs,
        disclaimers,
        errorCode: 'BACKEND_UNHEALTHY',
      },
    }
  } catch (err: any) {
    if (err instanceof SsrfBlockedError) {
      return {
        status: 'FAILED',
        method: 'SYNTACTIC_URL',
        ssrfBlockedReason: err.message,
        details: {
          summary: err.message,
          syntacticValid: false,
          externalAttempted: false,
          errorCode: err.code,
          disclaimers,
        },
      }
    }

    return {
      status: 'FAILED',
      method: 'HTTP_HEALTH_PROBE',
      details: {
        summary: `Backend service could not be reached (${err?.message || 'connection failed'}).`,
        syntacticValid: true,
        externalAttempted: true,
        errorCode: err?.code || 'UNREACHABLE',
        disclaimers,
      },
    }
  }
}

export async function verifyExternalDocumentUrl(
  rawUrl: string,
  adapter?: VerifierNetworkAdapter
): Promise<EvidenceProbeResult> {
  const syntax = validateExternalUrlSyntax(rawUrl)
  if (!syntax.valid || !syntax.parsed) {
    return {
      status: 'FAILED',
      method: 'SYNTACTIC_URL',
      ssrfBlockedReason: syntax.errorCode?.startsWith('SSRF') ? syntax.errorMessage : undefined,
      details: {
        summary: syntax.errorMessage || 'Invalid documentation URL.',
        syntacticValid: false,
        externalAttempted: false,
        errorCode: syntax.errorCode || 'INVALID_URL',
      },
    }
  }

  try {
    const res = await ssrfSafeFetch(syntax.parsed.toString(), { method: 'GET', adapter })
    if (res.statusCode >= 200 && res.statusCode < 400) {
      return {
        status: 'VERIFIED',
        method: 'HTTP_LIVE_PROBE',
        details: {
          summary: `Documentation URL responded with HTTP ${res.statusCode} in ${res.responseTimeMs}ms.`,
          syntacticValid: true,
          externalAttempted: true,
          httpStatus: res.statusCode,
          finalUrl: res.finalUrl,
          responseTimeMs: res.responseTimeMs,
          contentType: String(res.headers['content-type'] || ''),
        },
      }
    }
    return {
      status: res.statusCode === 401 || res.statusCode === 403 ? 'NEEDS_REVIEW' : 'FAILED',
      method: 'HTTP_LIVE_PROBE',
      details: {
        summary: `Documentation URL returned HTTP ${res.statusCode}.`,
        syntacticValid: true,
        externalAttempted: true,
        httpStatus: res.statusCode,
        finalUrl: res.finalUrl,
        responseTimeMs: res.responseTimeMs,
      },
    }
  } catch (err: any) {
    if (err instanceof SsrfBlockedError) {
      return {
        status: 'FAILED',
        method: 'SYNTACTIC_URL',
        ssrfBlockedReason: err.message,
        details: {
          summary: err.message,
          syntacticValid: false,
          externalAttempted: false,
          errorCode: err.code,
        },
      }
    }
    return {
      status: 'FAILED',
      method: 'HTTP_LIVE_PROBE',
      details: {
        summary: `Documentation URL unreachable (${err?.message || 'connection failed'}).`,
        syntacticValid: true,
        externalAttempted: true,
        errorCode: err?.code || 'UNREACHABLE',
      },
    }
  }
}
