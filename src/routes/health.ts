import type { FastifyInstance } from "fastify"
import type { DataSource } from "typeorm"

export function registerHealth(app: FastifyInstance, database: DataSource) {
  app.get(
    "/health",
    {
      schema: {
        tags: ["상태 확인"],
        summary: "API 상태 확인",
        description: "API가 응답하고 PostgreSQL 쿼리를 실행할 수 있는지 확인합니다.",
        response: {
          200: {
            description: "API와 PostgreSQL이 정상적으로 응답합니다.",
            type: "object",
            required: ["status"],
            properties: { status: { type: "string", enum: ["ok"] } },
          },
          503: {
            description: "PostgreSQL 상태 확인에 실패했습니다.",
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
}
