import { createApp } from './app.js'
import { config, validateSecurityConfig } from './config/env.js'
import { connectDatabase, disconnectDatabase, isMongoConnected } from './config/db.js'
import { ensureContinuityIndexes } from './modules/continuity/continuity.model.js'
import { ensureUserIndexes } from './modules/auth/user.model.js'
import { seedRepository } from './modules/repository/repository.seeder.js'
import { seedMentorProfiles } from './modules/connections/connection.model.js'
import { seedCollegeTemplates } from './modules/proposals/template.model.js'
import { seedScheduleTemplates } from './modules/schedules/schedule.seeder.js'
import { reminderEngineService } from './modules/notifications/reminder.engine.js'

async function bootstrap() {
  // Fail fast if production security invariants are violated
  validateSecurityConfig()

  // Connect to Database (or initialize explicit non-production fallback store)
  await connectDatabase()

  // Initialize and explicitly verify continuity unique, partial, and text indexes before serving traffic
  if (isMongoConnected()) {
    await ensureUserIndexes()
    const indexResult = await ensureContinuityIndexes()
    console.log(
      `[Database] Continuity indexes verified across ${indexResult.collections.length} collections.`
    )
  }

  // Seed repository, mentor profiles, and college templates into persistent storage
  await seedRepository()
  await seedMentorProfiles()
  await seedCollegeTemplates()
  await seedScheduleTemplates()
  await reminderEngineService.startScheduler()

  const app = createApp()

  const server = app.listen(config.PORT, '0.0.0.0', () => {
    console.log(`[CampusProjectHub Backend] Server listening on http://127.0.0.1:${config.PORT} (0.0.0.0:${config.PORT})`)
    console.log(`[CampusProjectHub Backend] AI Project Mentor endpoints ready at http://127.0.0.1:${config.PORT}/api/ai`)
  })

  // Graceful shutdown handling
  const shutdown = async () => {
    console.log('[CampusProjectHub Backend] Shutting down server gracefully...')
    reminderEngineService.stopScheduler()
    server.close(async () => {
      await disconnectDatabase()
      console.log('[CampusProjectHub Backend] Closed out remaining connections.')
      process.exit(0)
    })
  }

  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}

bootstrap().catch((err) => {
  console.error('[CampusProjectHub Backend] Fatal startup error:', err)
  process.exit(1)
})
