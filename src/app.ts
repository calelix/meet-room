import swagger from "@fastify/swagger"
import swaggerUi from "@fastify/swagger-ui"
import Fastify from "fastify"
import type { DataSource } from "typeorm"

export async function buildApp(database: DataSource, logger = false) {
  const app = Fastify({ logger })

  await app.register(swagger, {
    openapi: {
      openapi: "3.2.1",
      info: { title: "Meeting Room Booking", version: "0.1.0" },
    },
  })
  await app.register(swaggerUi, { routePrefix: "/docs" })

  app.addHook("onClose", async () => {
    if (database.isInitialized) {
      await database.destroy()
    }
  })

  app.get(
    "/health",
    {
      schema: {
        summary: "Check the API and PostgreSQL connection",
        response: {
          200: {
            type: "object",
            required: ["status"],
            properties: { status: { type: "string", enum: ["ok"] } },
          },
          503: {
            type: "object",
            required: ["status"],
            properties: { status: { type: "string", enum: ["unavailable"] } },
          },
        },
      },
    },
    async (request, reply) => {
      try {
        await database.query("SELECT 1")
        return { status: "ok" }
      } catch (err) {
        request.log.error({ err }, "PostgreSQL health check failed")
        return reply.code(503).send({ status: "unavailable" })
      }
    }
  )

  return app
}
