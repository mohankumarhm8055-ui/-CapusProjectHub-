import express, { Express } from 'express'
import cors from 'cors'
import { config } from './config/env.js'
import { getDatabaseStatus } from './config/db.js'
import authRoutes from './modules/auth/auth.routes.js'
import aiRoutes from './modules/ai/ai.routes.js'
import repositoryRoutes from './modules/repository/repository.routes.js'
import proposalRoutes from './modules/proposals/proposal.routes.js'
import connectionRoutes from './modules/connections/connection.routes.js'
import scheduleRoutes from './modules/schedules/schedule.routes.js'
import activitySubmissionRoutes from './modules/activity-submissions/submission.routes.js'
import weeklyReportRoutes from './modules/weekly-reports/weeklyReport.routes.js'
import notificationRoutes from './modules/notifications/notification.routes.js'
import facultyReviewRoutes from './modules/faculty-review/facultyReview.routes.js'
import finalLifecycleRoutes from './modules/final-lifecycle/lifecycle.routes.js'
import teamRoutes from './modules/teams/team.routes.js'
import registrationRoutes from './modules/registrations/registration.routes.js'
import workspaceRoutes from './modules/workspace/workspace.routes.js'
import intelligenceRoutes from './modules/intelligence/intelligence.routes.js'
import continuityRoutes from './modules/continuity/continuity.routes.js'
import { authenticate } from './middleware/auth.middleware.js'
import { errorHandler } from './middleware/error.middleware.js'

export function createApp(): Express {
  const app = express()

  // Trust Render / reverse-proxy X-Forwarded-* headers in production so express-rate-limit identifies client IPs safely
  if (config.NODE_ENV === 'production') {
    app.set('trust proxy', 1)
  }

  // Remove Express framework signature header
  app.disable('x-powered-by')

  // Baseline HTTP security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site')
    next()
  })

  // Environment-aware CORS configuration (strip trailing slashes for exact Origin header match)
  const configuredOrigins = config.CLIENT_URL.split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean)
  const devOrigins = ['http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173']
  const allowedOrigins =
    config.NODE_ENV === 'production'
      ? configuredOrigins
      : Array.from(new Set([...configuredOrigins, ...devOrigins]))

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true)
        if (isAllowedCorsOrigin(origin, allowedOrigins)) {
          return callback(null, true)
        }
        return callback(new Error(`CORS origin not allowed: ${origin}`))
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    })
  )

  // Require authentication before allocating larger JSON payloads for audio transcription; keep all other endpoints at 2MB
  app.use('/api/ai/voice/transcribe', authenticate, express.json({ limit: '10mb' }))
  app.use(express.json({ limit: '2mb' }))
  app.use(express.urlencoded({ extended: true, limit: '2mb' }))

  // Health check endpoint (includes persistence readiness)
  app.get('/health', (_req, res) => {
    const database = getDatabaseStatus()
    const ok = database.persistent || database.mode === 'in-memory-dev-fallback'
    res.status(ok ? 200 : 503).json({
      status: database.persistent
        ? 'ok'
        : database.mode === 'in-memory-dev-fallback'
        ? 'degraded'
        : 'unavailable',
      service: 'CampusProjectHub API',
      database,
      timestamp: new Date().toISOString(),
    })
  })

  // Authentication & session routes
  app.use('/api/auth', authRoutes)

  // Mount AI Project Mentor routes
  app.use('/api/ai', aiRoutes)

  // Mount Project Repository Intelligence Engine routes
  app.use('/api/repository', repositoryRoutes)

  // Mount Academic Proposal Generator routes
  app.use('/api/proposals', proposalRoutes)
  app.use('/api/ai/proposals', proposalRoutes)

  // Mount Senior-Junior Connection Intelligence routes
  app.use('/api/connections', connectionRoutes)

  // Mount Academic Project Schedule Manager & Template Initialization routes
  app.use('/api/schedules', scheduleRoutes)

  // Mount Project Team Management & Academic Project Registration Lifecycle routes
  app.use('/api/teams', teamRoutes)
  app.use('/api/registrations', registrationRoutes)

  // Mount Milestone 3 Project Management Workspace routes
  app.use('/api/workspace', workspaceRoutes)

  // Mount Phase 2 Project Intelligence & Evidence Verification routes
  app.use('/api/intelligence', intelligenceRoutes)

  // Mount Project Continuity & Verification Engine routes
  app.use('/api/continuity', continuityRoutes)

  // Mount Student Activity Tracker & Evidence Submission routes
  app.use('/api/activity-submissions', activitySubmissionRoutes)

  // Mount Weekly Student Progress Reporting routes
  app.use('/api/weekly-reports', weeklyReportRoutes)

  // Mount Academic Notification Centre & Deadline Reminder Engine routes
  app.use('/api/notifications', notificationRoutes)

  // Mount Faculty Review and Approval Workspace routes
  app.use('/api/faculty-review', facultyReviewRoutes)

  // Mount Final Project Completion & Faculty-Controlled Publication routes
  app.use('/api/final-lifecycle', finalLifecycleRoutes)

  // Return structured JSON 404 for unmatched API routes instead of Express HTML fallback
  app.use('/api', (req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'ENDPOINT_NOT_FOUND',
        message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      },
    })
  })

  // Standardized Error Handler
  app.use(errorHandler)

  return app
}

/**
 * Validates CORS origins using exact configured matches plus Netlify deploy/branch
 * preview subdomains derived from an explicitly configured https *.netlify.app host.
 */
export function isAllowedCorsOrigin(origin: string, allowedOrigins: string[]): boolean {
  const normalized = origin.trim().replace(/\/$/, '')
  if (allowedOrigins.includes(normalized)) {
    return true
  }

  let parsedOrigin: URL
  try {
    parsedOrigin = new URL(normalized)
  } catch {
    return false
  }

  if (parsedOrigin.protocol !== 'https:') {
    return false
  }

  const originHost = parsedOrigin.hostname.toLowerCase()
  return allowedOrigins.some((allowed) => {
    try {
      const allowedUrl = new URL(allowed)
      if (allowedUrl.protocol !== 'https:') return false
      const allowedHost = allowedUrl.hostname.toLowerCase()
      if (!allowedHost.endsWith('.netlify.app')) return false
      return originHost.endsWith(`--${allowedHost}`) || originHost.endsWith(`.${allowedHost}`)
    } catch {
      return false
    }
  })
}
