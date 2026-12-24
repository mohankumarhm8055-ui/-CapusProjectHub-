import React, { useEffect, useState } from 'react'
import { getApiHeaders, resolveBackendAssetUrl } from '../../services/sessionService'

interface RepositoryAssetImageProps {
  src: string
  fallbackSrc: string
  alt: string
  className?: string
  loading?: 'lazy' | 'eager'
}

function requiresBearerAuth(url: string): boolean {
  return (
    url.includes('/api/repository/assets/') ||
    url.includes('/api/repository/admin/assets/')
  )
}

/**
 * Renders public images directly and fetches access-controlled repository images
 * using the user's Bearer JWT token into a revocable Blob object URL.
 */
export const RepositoryAssetImage: React.FC<RepositoryAssetImageProps> = ({
  src,
  fallbackSrc,
  alt,
  className,
  loading = 'lazy',
}) => {
  const normalizedSrc = resolveBackendAssetUrl(src) || fallbackSrc
  const needsAuth = requiresBearerAuth(normalizedSrc)
  const [resolvedState, setResolvedState] = useState<{
    sourceUrl: string
    blobUrl: string | null
    hasError: boolean
  }>({ sourceUrl: '', blobUrl: null, hasError: false })

  useEffect(() => {
    if (!needsAuth) return

    let cancelled = false
    let activeObjectUrl: string | null = null
    const controller = new AbortController()

    fetch(normalizedSrc, {
      headers: getApiHeaders({}, false),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.blob()
      })
      .then((blob) => {
        if (cancelled) return
        activeObjectUrl = URL.createObjectURL(blob)
        setResolvedState({
          sourceUrl: normalizedSrc,
          blobUrl: activeObjectUrl,
          hasError: false,
        })
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedState({
            sourceUrl: normalizedSrc,
            blobUrl: null,
            hasError: true,
          })
        }
      })

    return () => {
      cancelled = true
      controller.abort()
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl)
      }
    }
  }, [normalizedSrc, needsAuth])

  const matchingResolved =
    resolvedState.sourceUrl === normalizedSrc ? resolvedState : null

  const effectiveSrc = !needsAuth
    ? normalizedSrc || fallbackSrc
    : matchingResolved?.hasError
    ? fallbackSrc
    : matchingResolved?.blobUrl || fallbackSrc

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      className={className}
      loading={loading}
      onError={(e) => {
        if (e.currentTarget.src !== fallbackSrc) {
          e.currentTarget.onerror = null
          e.currentTarget.src = fallbackSrc
        }
      }}
    />
  )
}

export default RepositoryAssetImage
