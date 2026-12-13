import { buildApp } from "./app"
import { createDataSource } from "./data-source"
import { readAuthConfig } from "./config"

async function start() {
  const auth = readAuthConfig(process.env)
  const database = createDataSource()
  const app = await buildApp({ database, logger: true, auth })

  try {
    await database.initialize()
    await app.listen({
      host: process.env.HOST ?? "127.0.0.1",
      port: Number(process.env.PORT ?? 3001),
    })
  } catch (error) {
    await app.close()
    throw error
  }

  const shutdown = () => {
    process.off("SIGINT", shutdown)
    process.off("SIGTERM", shutdown)
    app.close().catch((err) => {
      app.log.error({ err }, "Shutdown failed")
      process.exitCode = 1
    })
  }

  process.on("SIGINT", shutdown)
  process.on("SIGTERM", shutdown)
}

start().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
