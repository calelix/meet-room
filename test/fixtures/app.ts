import { randomUUID } from "node:crypto"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { LightMyRequestResponse } from "fastify"
import { expect, inject, test as baseTest } from "vitest"
import { buildApp } from "../../src/app"
import { createDataSource } from "../../src/data-source"

export const authOptions = { baseURL: "http://localhost:3001", secret: "test-secret-with-at-least-32-characters" }

export function cookieHeader(response: LightMyRequestResponse): string {
  const cookies = response.headers["set-cookie"]
  if (!cookies) throw new Error("Response did not include a Set-Cookie header")
  return [cookies]
    .flat()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ")
}

async function createTestApp(url: string, onCleanup: (cleanup: () => Promise<void>) => void) {
  const database = createDataSource(url)
  const app = await buildApp({ database, auth: authOptions })
  onCleanup(() => app.close())
  app.get("/test/session", { preHandler: app.requireSession }, async (request) => request.session)
  return { app, database }
}

export const test = baseTest
  .extend("databaseURL", () => inject("testDatabaseURL"))
  .extend("unavailableDatabaseURL", () => {
    const url = new URL("postgresql://unused:unused@localhost/unused")
    url.searchParams.set("host", join(tmpdir(), `meet-room-${randomUUID()}`))
    return url.href
  })
  .extend("application", async ({ databaseURL }, { onCleanup }) => {
    const application = await createTestApp(databaseURL, onCleanup)
    await application.database.initialize()
    return application
  })
  .extend("app", ({ application }) => application.app)
  .extend("database", ({ application }) => application.database)
  .extend("uninitializedApp", async ({ databaseURL }, { onCleanup }) => {
    const { app } = await createTestApp(databaseURL, onCleanup)
    return app
  })
  .extend("unavailableApp", async ({ unavailableDatabaseURL }, { onCleanup }) => {
    const { app } = await createTestApp(unavailableDatabaseURL, onCleanup)
    return app
  })
  .extend("emails", async ({ database }, { onCleanup }) => {
    const email = `test+${randomUUID()}@example.com`
    const invalidEmail = email.replace("@", "-")
    onCleanup(async () => {
      await database.query('DELETE FROM "user" WHERE "email" IN ($1, $2)', [email, invalidEmail])
    })
    return { email, invalidEmail }
  })
  .extend("email", ({ emails }) => emails.email)
  .extend("invalidEmail", ({ emails }) => emails.invalidEmail)
  .extend("signup", ({ app, email }) => async () => {
    const password = "test-password-123"
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      payload: { name: "Session Test", email, password },
    })
    expect(response.statusCode).toBe(200)
    const { user, token } = response.json<{ user: { id: string }; token: string }>()
    return { userId: user.id, cookie: cookieHeader(response), email, password, token }
  })
