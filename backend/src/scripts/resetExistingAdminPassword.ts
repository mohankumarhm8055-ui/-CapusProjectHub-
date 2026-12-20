import { createInterface } from 'node:readline'
import mongoose from 'mongoose'
import { connectDatabase, disconnectDatabase, isMongoConnected } from '../config/db.js'
import { hashPassword, validatePasswordStrength } from '../modules/auth/auth.service.js'
import { MongoUserModel } from '../modules/auth/user.model.js'

const REQUIRED_DB_NAME = 'campusprojecthub'
const TARGET_ADMIN_EMAIL = 'mohankumarhm@gmail.com'
const TARGET_ADMIN_ROLE = 'admin' as const

function cliError(code: string, message: string): Error {
  const err = new Error(message) as Error & { code: string }
  err.code = code
  return err
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown error')
  return raw
    .replace(/mongodb(?:\+srv)?:\/\/[^\s'"]+/gi, '[MONGODB_URI_REDACTED]')
    .replace(/scrypt:[a-f0-9]+:[a-f0-9]+/gi, '[HASH_REDACTED]')
}

function assertSafeCliFlags(argv: string[]): void {
  for (const arg of argv) {
    if (arg === '--password' || arg.startsWith('--password=') || arg === '-p') {
      throw cliError(
        'INSECURE_CLI_FLAG',
        'Passing passwords as CLI arguments is forbidden. Enter the password only at the hidden terminal prompt.'
      )
    }
  }
}

function promptExactText(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(cliError('TTY_REQUIRED', 'Interactive terminal TTY is required for confirmation.'))
      return
    }
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    })
    rl.once('SIGINT', () => {
      rl.close()
      reject(cliError('ABORTED', 'Aborted by operator.'))
    })
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer)
    })
  })
}

function promptHiddenPassword(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(
        cliError(
          'TTY_REQUIRED',
          'Interactive TTY is required to read passwords securely without echoing.'
        )
      )
      return
    }

    process.stdout.write(question)
    const stdin = process.stdin
    const wasRaw = stdin.isRaw
    let value = ''

    const cleanup = () => {
      stdin.removeListener('data', onData)
      try {
        if (typeof stdin.setRawMode === 'function') {
          stdin.setRawMode(Boolean(wasRaw))
        }
      } catch {
        // Ignore raw mode restoration issues
      }
      stdin.pause()
    }

    const onData = (chunk: Buffer) => {
      const str = chunk.toString('utf8')
      for (const ch of str) {
        if (ch === '\u0003') {
          process.stdout.write('\n')
          cleanup()
          reject(cliError('ABORTED', 'Aborted by operator.'))
          return
        }
        if (ch === '\r' || ch === '\n') {
          process.stdout.write('\n')
          cleanup()
          resolve(value)
          return
        }
        if (ch === '\u0008' || ch === '\u007f') {
          value = value.slice(0, -1)
          continue
        }
        if (ch >= ' ') {
          value += ch
        }
      }
    }

    stdin.setRawMode(true)
    stdin.resume()
    stdin.on('data', onData)
  })
}

async function runCli(): Promise<void> {
  assertSafeCliFlags(process.argv.slice(2))

  if (!process.stdin.isTTY) {
    throw cliError(
      'TTY_REQUIRED',
      'This password reset utility requires an interactive terminal so passwords are never echoed or piped.'
    )
  }

  console.log('\n=== CampusProjectHub Restricted Admin Password Reset ===\n')

  try {
    const connected = await connectDatabase()
    if (!connected || !isMongoConnected()) {
      throw cliError(
        'DATABASE_UNAVAILABLE',
        'Failed to connect to MongoDB. Ensure the configured database is reachable before retrying.'
      )
    }

    const dbName = mongoose.connection.name || mongoose.connection.db?.databaseName || ''
    if (dbName !== REQUIRED_DB_NAME) {
      throw cliError(
        'WRONG_DATABASE',
        `Safety check failed: connected database "${dbName || 'unknown'}" is not "${REQUIRED_DB_NAME}". Aborting without changes.`
      )
    }

    const existingAccount = await MongoUserModel.findOne({ email: TARGET_ADMIN_EMAIL })
      .select('_id fullName email role')
      .exec()

    if (!existingAccount) {
      throw cliError(
        'ACCOUNT_NOT_FOUND',
        `Target administrator account "${TARGET_ADMIN_EMAIL}" does not exist in "${REQUIRED_DB_NAME}". No accounts will be created.`
      )
    }

    if (existingAccount.role !== TARGET_ADMIN_ROLE) {
      throw cliError(
        'ROLE_MISMATCH',
        `Safety check failed: account "${existingAccount.email}" has role "${existingAccount.role}", expected "${TARGET_ADMIN_ROLE}". Aborting without changes.`
      )
    }

    console.log('--- Target Administrator Account ---')
    console.log(`Database  : ${dbName}`)
    console.log(`ID        : ${existingAccount._id.toString()}`)
    console.log(`Full Name : ${existingAccount.fullName}`)
    console.log(`Email     : ${existingAccount.email}`)
    console.log(`Role      : ${existingAccount.role}`)
    console.log('------------------------------------\n')

    const newPassword = await promptHiddenPassword(
      'Enter new password (hidden, min 8 chars with letter + number/symbol): '
    )
    const confirmPassword = await promptHiddenPassword('Confirm new password (hidden): ')
    if (newPassword !== confirmPassword) {
      throw cliError('PASSWORD_MISMATCH', 'Passwords do not match. Password was NOT updated.')
    }

    validatePasswordStrength(newPassword)
    const newPasswordHash = hashPassword(newPassword)

    const confirmation = await promptExactText(
      `Type YES (exact uppercase) to update password for ${existingAccount.email}: `
    )
    if (confirmation !== 'YES') {
      console.log('Cancelled. Confirmation did not match YES; password was NOT modified.')
      return
    }

    const updateResult = await MongoUserModel.updateOne(
      {
        _id: existingAccount._id,
        email: TARGET_ADMIN_EMAIL,
        role: TARGET_ADMIN_ROLE,
      },
      {
        $set: {
          passwordHash: newPasswordHash,
          updatedAt: new Date(),
        },
      },
      {
        runValidators: true,
        timestamps: false,
      }
    ).exec()

    if (updateResult.matchedCount !== 1 || updateResult.modifiedCount !== 1) {
      throw cliError(
        'UPDATE_VERIFICATION_FAILED',
        `Unexpected update result (matchedCount=${updateResult.matchedCount}, modifiedCount=${updateResult.modifiedCount}). Expected exactly 1 modified document.`
      )
    }

    console.log(
      `\nPassword updated successfully for ${existingAccount.email} (ID: ${existingAccount._id.toString()}, modifiedCount: ${updateResult.modifiedCount}).\n`
    )
  } finally {
    await disconnectDatabase()
  }
}

const isDirectExecution =
  typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module

if (isDirectExecution) {
  runCli()
    .then(() => process.exit(0))
    .catch((err: unknown) => {
      console.error(`\n[Admin Password Reset Blocked] ${sanitizeErrorMessage(err)}`)
      process.exit(1)
    })
}
