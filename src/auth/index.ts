import type { FastifyInstance, FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from "fastify"
import { Pool } from "pg"
import type { DataSource } from "typeorm"

declare module "fastify" {
  interface FastifyInstance {
    requireSession: preHandlerAsyncHookHandler
    readSession(request: FastifyRequest, reply: FastifyReply): Promise<FastifyRequest["session"]>
  }

  interface FastifyRequest {
    session: { user: { id: string } } | null
  }
}

const formContentType = /^application\/x-www-form-urlencoded(?:\s*;|$)/i

function forwardCookies(reply: FastifyReply, headers: Headers) {
  for (const cookie of headers.getSetCookie()) {
    reply.header("set-cookie", cookie)
  }
}

export async function registerAuth(
  app: FastifyInstance,
  database: DataSource,
  { baseURL, secret }: { baseURL: string; secret: string }
) {
  if (database.options.type !== "postgres" || !database.options.url) {
    throw new Error("Better Auth requires a PostgreSQL connection URL")
  }

  const [{ betterAuth }, { fromNodeHeaders }] = await Promise.all([import("better-auth"), import("better-auth/node")])
  const authPool = new Pool({ connectionString: database.options.url })
  authPool.on("error", (err) => app.log.error({ err }, "Better Auth PostgreSQL connection failed"))
  app.addHook("onClose", async () => {
    await authPool.end()
  })

  const authURL = new URL(baseURL)
  const auth = betterAuth({
    baseURL: authURL.origin,
    secret,
    database: authPool,
    emailAndPassword: { enabled: true },
  })

  app.decorateRequest("session", null)
  app.decorate("readSession", async (request: FastifyRequest, reply: FastifyReply) => {
    const response = await auth.api.getSession({ headers: fromNodeHeaders(request.headers), asResponse: true })
    if (!response.ok && response.status !== 401) {
      throw new Error(`Better Auth getSession returned HTTP ${response.status}`)
    }

    forwardCookies(reply, response.headers)
    const session: FastifyRequest["session"] = response.ok ? await response.json() : null
    return session ? { user: { id: session.user.id } } : null
  })

  app.decorate("requireSession", async (request, reply) => {
    try {
      const session = await app.readSession(request, reply)
      if (!session) {
        return reply.code(401).send({ error: "Unauthorized" })
      }
      request.session = session
    } catch (err) {
      request.log.error({ err }, "Better Auth session lookup failed")
      return reply.code(500).send({ error: "Internal Server Error" })
    }
  })

  await app.register(async (authRoutes) => {
    authRoutes.addContentTypeParser(formContentType, { parseAs: "string" }, (_request, body, done) => {
      done(null, body)
    })

    authRoutes.route({
      method: ["GET", "POST"],
      url: "/api/auth/*",
      schema: { hide: true },
      async handler(request, reply) {
        try {
          const headers = fromNodeHeaders(request.headers)
          const isForm = formContentType.test(headers.get("content-type") ?? "")
          const body = isForm && typeof request.body === "string" ? request.body : JSON.stringify(request.body)
          headers.delete("content-length")

          const response = await auth.handler(
            new Request(new URL(request.url, authURL), { method: request.method, headers, body })
          )

          for (const [key, value] of response.headers) {
            if (key !== "set-cookie") {
              reply.header(key, value)
            }
          }
          forwardCookies(reply, response.headers)

          return reply.code(response.status).send(response.body ? await response.text() : null)
        } catch (err) {
          request.log.error({ err }, "Better Auth request failed")
          return reply.code(500).send({ error: "Internal Server Error" })
        }
      },
    })
  })
}
