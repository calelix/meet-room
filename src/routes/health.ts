import type { FastifyInstance } from "fastify"
import type { DataSource } from "typeorm"
import { ApiError, errorSchema } from "./errors"

export function registerHealth(app: FastifyInstance, database: DataSource) {
  app.get(
    "/health",
    {
      schema: {
        tags: ["Health"],
        summary: "API health check",
        description: "Checks whether the API responds and can execute a PostgreSQL query.",
        response: {
          200: {
            description: "The API and PostgreSQL respond successfully.",
            type: "object",
            required: ["status"],
            properties: { status: { type: "string", enum: ["ok"] } },
          },
          503: {
            description: "The PostgreSQL health check failed.",
            ...errorSchema("SERVICE_UNAVAILABLE"),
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
        return reply.code(503).send(new ApiError("SERVICE_UNAVAILABLE").toResponse())
      }
    }
  )
}
