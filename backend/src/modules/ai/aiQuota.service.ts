import mongoose, { Schema, Document } from 'mongoose'
import { config } from '../../config/env.js'
import { isMongoConnected } from '../../config/db.js'

export interface AIUserQuotaStatus {
  userId: string
  dateKey: string
  used: number
  limit: number
  remaining: number
  exceeded: boolean
}

interface AIUserQuotaDocument extends Document {
  userId: string
  dateKey: string
  used: number
  updatedAt: Date
}

const AIUserQuotaSchema = new Schema<AIUserQuotaDocument>(
  {
    userId: { type: String, required: true, index: true },
    dateKey: { type: String, required: true, index: true },
    used: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
)

AIUserQuotaSchema.index({ userId: 1, dateKey: 1 }, { unique: true })

export const MongoAIUserQuotaModel =
  mongoose.models.AIUserQuota ||
  mongoose.model<AIUserQuotaDocument>('AIUserQuota', AIUserQuotaSchema)

function getUtcDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

/**
 * Redacts personal identifiers (emails, college USNs, phone numbers) and credential tokens
 * before sending context or workspace metadata to external AI providers.
 */
export function sanitizeForExternalAI(input: string): string {
  if (!input) return ''
  return input
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL_REDACTED]')
    .replace(/\b[1-4][A-Za-z]{2}\d{2}[A-Za-z]{2,4}\d{3}\b/g, '[USN_REDACTED]')
    .replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)?\d{3}[\s-]?\d{4,5}\b/g, (match) => {
      const digits = match.replace(/\D/g, '')
      return digits.length >= 10 ? '[PHONE_REDACTED]' : match
    })
    .replace(
      /(AIza[A-Za-z0-9_-]{12,}|AQ\.[A-Za-z0-9._-]{12,}|gsk_[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9_-]{10,}|Bearer\s+[A-Za-z0-9._-]+)/gi,
      '[SECRET_REDACTED]'
    )
}

/**
 * Per-user daily live AI quota guard protecting shared free-tier API keys
 * while transparently allowing fallback to the deterministic local engine when exceeded.
 */
class AIQuotaService {
  private inMemoryCounts = new Map<string, number>()

  private keyFor(userId: string, dateKey: string): string {
    return `${userId}:${dateKey}`
  }

  getDailyLimit(): number {
    return config.AI_USER_DAILY_LIVE_LIMIT || 25
  }

  async getUsage(userId: string): Promise<AIUserQuotaStatus> {
    const dateKey = getUtcDateKey()
    const limit = this.getDailyLimit()
    let used = 0

    if (isMongoConnected()) {
      const doc = await MongoAIUserQuotaModel.findOne({ userId, dateKey }).lean<AIUserQuotaDocument | null>()
      used = typeof doc?.used === 'number' ? doc.used : 0
    } else {
      used = this.inMemoryCounts.get(this.keyFor(userId, dateKey)) || 0
    }

    return {
      userId,
      dateKey,
      used,
      limit,
      remaining: Math.max(0, limit - used),
      exceeded: used >= limit,
    }
  }

  async checkAndConsumeLiveQuota(
    userId: string
  ): Promise<{ allowed: boolean; status: AIUserQuotaStatus }> {
    const dateKey = getUtcDateKey()
    const limit = this.getDailyLimit()

    if (isMongoConnected()) {
      const updated = await MongoAIUserQuotaModel.findOneAndUpdate(
        { userId, dateKey, used: { $lt: limit } },
        { $inc: { used: 1 }, $setOnInsert: { userId, dateKey } },
        { new: true, upsert: true }
      ).catch(async (err: any) => {
        if (err?.code === 11000) {
          return MongoAIUserQuotaModel.findOneAndUpdate(
            { userId, dateKey, used: { $lt: limit } },
            { $inc: { used: 1 } },
            { new: true }
          )
        }
        throw err
      })

      if (!updated) {
        const status = await this.getUsage(userId)
        return { allowed: false, status }
      }

      return {
        allowed: true,
        status: {
          userId,
          dateKey,
          used: updated.used,
          limit,
          remaining: Math.max(0, limit - updated.used),
          exceeded: updated.used >= limit,
        },
      }
    }

    const memKey = this.keyFor(userId, dateKey)
    const current = this.inMemoryCounts.get(memKey) || 0
    if (current >= limit) {
      return {
        allowed: false,
        status: {
          userId,
          dateKey,
          used: current,
          limit,
          remaining: 0,
          exceeded: true,
        },
      }
    }

    const next = current + 1
    this.inMemoryCounts.set(memKey, next)
    return {
      allowed: true,
      status: {
        userId,
        dateKey,
        used: next,
        limit,
        remaining: Math.max(0, limit - next),
        exceeded: next >= limit,
      },
    }
  }

  clearInMemory(): void {
    this.inMemoryCounts.clear()
  }
}

export const aiQuotaService = new AIQuotaService()
