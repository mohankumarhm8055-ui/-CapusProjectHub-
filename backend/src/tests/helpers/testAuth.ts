import http from 'node:http'
import { AddressInfo } from 'node:net'
import type { Express } from 'express'
import { authService } from '../../modules/auth/auth.service.js'
import { UserRole, IPublicUser, UserRepository } from '../../modules/auth/user.model.js'
import { hashPassword } from '../../modules/auth/auth.service.js'

export async function startTestServer(
  app: Express,
  port: number = 0
): Promise<{ server: http.Server; port: number; baseUrl: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app)
    server.once('error', (err) => {
      reject(err)
    })
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo | null
      if (!addr || typeof addr === 'string') {
        server.close()
        reject(new Error('Failed to bind ephemeral HTTP test server port'))
        return
      }
      resolve({
        server,
        port: addr.port,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      })
    })
  })
}

export async function closeTestServer(server: http.Server | null | undefined): Promise<void> {
  if (!server) return
  await new Promise<void>((resolve) => {
    server.close(() => resolve())
  })
}

export interface TestAuthSession {
  id: string
  user: IPublicUser
  token: string
  headers: Record<string, string>
}

export function enableTestInMemoryFallback(): void {
  process.env.ALLOW_INMEMORY_FALLBACK = 'true'
}

export async function createAuthenticatedTestUser(params: {
  label?: string
  role: UserRole
  fullName: string
  department?: string
}): Promise<TestAuthSession> {
  enableTestInMemoryFallback()

  const slug = (params.label || params.role)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
  const unique = `${slug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const email = `${unique}@campusprojecthub.edu`
  const password = 'TestPassword@2026'

  let user: IPublicUser
  if (params.role === 'student') {
    const uniqueUsn = `USN-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    const res = await authService.register({
      email,
      password,
      fullName: params.fullName,
      role: 'student',
      department: params.department || 'Computer Science & Engineering',
      collegeName: 'RV College of Engineering',
      usnOrEmployeeId: uniqueUsn,
      semesterOrDesignation: '7th Semester',
      academicYear: '2026-27',
    })
    return {
      id: res.user.id,
      user: res.user,
      token: res.token,
      headers: { Authorization: `Bearer ${res.token}` },
    }
  }

  user = await authService.provisionUserByAdmin({
    email,
    password,
    fullName: params.fullName,
    role: params.role,
    department: params.department || 'Computer Science & Engineering',
  })

  const loginRes = await authService.login({ email, password })
  return {
    id: user.id,
    user: loginRes.user,
    token: loginRes.token,
    headers: { Authorization: `Bearer ${loginRes.token}` },
  }
}

/**
 * Ensures a Mongo user exists for a given profile or email during tests.
 */
export async function findOrCreateTestUserByEmail(params: {
  email: string
  role: UserRole
  fullName: string
}): Promise<TestAuthSession> {
  const password = 'TestPassword@2026'
  const existing = await UserRepository.findByEmail(params.email)
  if (!existing) {
    await UserRepository.create({
      email: params.email,
      passwordHash: hashPassword(password),
      role: params.role,
      fullName: params.fullName,
      isActive: true,
    })
  }
  const loginRes = await authService.login({ email: params.email, password })
  return {
    id: loginRes.user.id,
    user: loginRes.user,
    token: loginRes.token,
    headers: { Authorization: `Bearer ${loginRes.token}` },
  }
}
