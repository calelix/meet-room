import swagger from "@fastify/swagger"
import swaggerUi from "@fastify/swagger-ui"
import Fastify from "fastify"
import type { DataSource } from "typeorm"
import { registerAuth } from "./auth"
import { authOpenApi } from "./auth/openapi"
import { registerHealth } from "./routes/health"

export async function buildApp({
  database,
  logger = false,
  auth,
}: {
  database: DataSource
  logger?: boolean
  auth: { baseURL: string; secret: string }
}) {
  const app = Fastify({ logger })

  await app.register(swagger, {
    openapi: {
      openapi: "3.2.1",
      info: { title: "Meeting Room Booking", version: "0.1.0" },
      ...authOpenApi(auth.baseURL),
    },
  })
  await app.register(swaggerUi, { routePrefix: "/docs" })

  await registerAuth(app, database, auth)
  app.addHook("onClose", async () => {
    if (database.isInitialized) await database.destroy()
  })
  registerHealth(app, database)

  return app
}
