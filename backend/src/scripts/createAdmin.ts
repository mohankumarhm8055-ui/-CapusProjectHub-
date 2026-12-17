import { createInterface } from 'node:readline'
import mongoose from 'mongoose'
import { connectDatabase, disconnectDatabase, isMongoConnected } from '../config/db.js'
import { hashPassword, validatePasswordStrength } from '../modules/auth/auth.service.js'
import {
  ensureUserIndexes,
  MongoUserModel,
  toPublicUser,
  UserRepository,
  type IPublicUser,
} from '../modules/auth/user.model.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface CreateAdminCliInput {
  email: string
  password: string
  fullName: string
  department?: string
  collegeName?: string
  confirmed: boolean
}

export interface CreateAdminCliResult {
  created: boolean
  admin?: IPublicUser
  dbName: string
  previousAdminCount: number
  abortedReason?: string
}

function cliError(code: string, message: string): Error {
  const err = new Error(message) as Error & { code: string }
  err.code = code
  return err
}

export async function provisionAdminCliAccount(
  input: CreateAdminCliInput
): Promise<CreateAdminCliResult> {
  if (!isMongoConnected()) {
    throw cliError(
      'DATABASE_UNAVAILABLE',
      'MongoDB must be connected to provision an administrator account. In-memory fallback is never permitted.'
    )
  }

  const dbName = mongoose.connection.name || 'unknown'
  const cleanEmail = input.email.toLowerCase().trim()
  const cleanName = input.fullName.trim()

  if (!EMAIL_PATTERN.test(cleanEmail)) {
    throw cliError('INVALID_EMAIL', 'Provide a valid administrator email address.')
  }
  if (cleanName.length < 2) {
    throw cliError('INVALID_NAME', 'Administrator full name must be at least 2 characters.')
  }

  validatePasswordStrength(input.password)

  const existing = await UserRepository.findByEmail(cleanEmail)
  if (existing) {
    if (existing.role === 'admin') {
      throw cliError(
        'DUPLICATE_ADMIN',
        `An administrator account already exists for "${cleanEmail}".`
      )
    }
    throw cliError(
      'ROLE_ELEVATION_FORBIDDEN',
      `Refused: "${cleanEmail}" belongs to an existing ${existing.role} account. Existing student or faculty accounts will never be overwritten or elevated to administrator.`
    )
  }

  const previousAdminCount = await MongoUserModel.countDocuments({ role: 'admin' }).exec()

  if (!input.confirmed) {
    return {
      created: false,
      dbName,
      previousAdminCount,
      abortedReason: 'Administrator creation cancelled by operator.',
    }
  }

  const passwordHash = hashPassword(input.password)
  const created = await UserRepository.create({
    email: cleanEmail,
    passwordHash,
    role: 'admin',
    fullName: cleanName,
    department: input.department?.trim() || 'Administration',
    collegeName: input.collegeName?.trim() || undefined,
    approvalStatus: 'APPROVED',
    onboardingVersion: 2,
    academicProfileCompleted: true,
    isActive: true,
  })

  return {
    created: true,
    admin: toPublicUser(created),
    dbName,
    previousAdminCount,
  }
}

function parseCliArgs(argv: string[]): {
  email?: string
  fullName?: string
  department?: string
  collegeName?: string
} {
  const out: {
    email?: string
    fullName?: string
    department?: string
    collegeName?: string
  } = {}

  for (const arg of argv) {
    if (arg === '--password' || arg.startsWith('--password=') || arg === '-p') {
      throw cliError(
        'INSECURE_CLI_FLAG',
        'Passing passwords as CLI arguments is forbidden. Run the script without password flags and enter the password at the hidden terminal prompt.'
      )
    }
    if (arg.startsWith('--email=')) out.email = arg.slice('--email='.length)
    else if (arg.startsWith('--name=')) out.fullName = arg.slice('--name='.length)
    else if (arg.startsWith('--department=')) out.department = arg.slice('--department='.length)
    else if (arg.startsWith('--college=')) out.collegeName = arg.slice('--college='.length)
  }
  return out
}

function promptText(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    })
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer.trim())
    })
  })
}

function promptHiddenPassword(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(
        cliError(
          'TTY_REQUIRED',
          'Interactive TTY is required to read administrator passwords securely without echoing.'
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
  const args = parseCliArgs(process.argv.slice(2))

  if (!process.stdin.isTTY) {
    throw cliError(
      'TTY_REQUIRED',
      'This administrator provisioning tool requires an interactive terminal so passwords are never displayed or piped.'
    )
  }

  console.log('\n=== CampusProjectHub Restricted Administrator Provisioning CLI ===\n')

  const connected = await connectDatabase()
  if (!connected) {
    throw cliError(
      'DATABASE_UNAVAILABLE',
      'Failed to connect to MongoDB. Check MONGODB_URI configuration before running provisioning.'
    )
  }

  try {
    await ensureUserIndexes()

    const dbName = mongoose.connection.name || 'campusprojecthub'
    const existingAdminCount = await MongoUserModel.countDocuments({ role: 'admin' }).exec()
    console.log(`Target Database       : ${dbName}`)
    console.log(`Existing Admins Found : ${existingAdminCount}\n`)

    const email = (args.email || (await promptText('Administrator email: '))).toLowerCase().trim()
    if (!EMAIL_PATTERN.test(email)) {
      throw cliError('INVALID_EMAIL', 'Invalid administrator email format.')
    }

    const existingUser = await UserRepository.findByEmail(email)
    if (existingUser) {
      if (existingUser.role === 'admin') {
        throw cliError('DUPLICATE_ADMIN', `Administrator already exists for "${email}".`)
      }
      throw cliError(
        'ROLE_ELEVATION_FORBIDDEN',
        `Refused: "${email}" belongs to an existing ${existingUser.role} account. Existing student/faculty accounts cannot be overwritten or elevated.`
      )
    }

    const fullName = (args.fullName || (await promptText('Administrator full name: '))).trim()
    if (fullName.length < 2) {
      throw cliError('INVALID_NAME', 'Full name must be at least 2 characters.')
    }

    const department =
      args.department !== undefined
        ? args.department.trim()
        : (await promptText('Department (optional, default Administration): ')) || 'Administration'

    const collegeName =
      args.collegeName !== undefined
        ? args.collegeName.trim()
        : await promptText('Institution / College Name (optional): ')

    const password = await promptHiddenPassword('Password (hidden, min 8 chars with letter + number/symbol): ')
    validatePasswordStrength(password)

    const confirmPassword = await promptHiddenPassword('Confirm password (hidden): ')
    if (password !== confirmPassword) {
      throw cliError('PASSWORD_MISMATCH', 'Passwords did not match. No account was created.')
    }

    console.log('\n--- Provisioning Summary ---')
    console.log(`Database        : ${dbName}`)
    console.log(`Email           : ${email}`)
    console.log(`Full Name       : ${fullName}`)
    console.log(`Role            : admin (active & approved)`)
    console.log(`Department      : ${department || 'Administration'}`)
    if (collegeName) console.log(`Institution     : ${collegeName}`)
    console.log('----------------------------\n')

    const confirmAnswer = await promptText('Type YES to create this administrator account: ')
    const result = await provisionAdminCliAccount({
      email,
      password,
      fullName,
      department,
      collegeName: collegeName || undefined,
      confirmed: confirmAnswer === 'YES',
    })

    if (!result.created) {
      console.log('Cancelled. No administrator account was created.')
      return
    }

    console.log(
      `\nAdministrator account created successfully: ${result.admin!.email} (id: ${result.admin!.id}).`
    )
    console.log('Sign in via /signin and open /admin to manage users and issue faculty invitations.\n')
  } finally {
    await disconnectDatabase()
  }
}

const isDirectExecution = typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module

if (isDirectExecution) {
  runCli()
    .then(() => process.exit(0))
    .catch((err: any) => {
      console.error(`\n[Admin Provisioning Blocked] ${err?.message || err}`)
      process.exit(1)
    })
}
