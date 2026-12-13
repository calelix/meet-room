import { expect } from "vitest"
import { test } from "../fixtures/app"

const protectedURL = "/test/session"

test("the protected route requires a session cookie", async ({ app }) => {
  const response = await app.inject(protectedURL)

  expect(response.statusCode).toBe(401)
})

test("the protected route rejects an invalid session cookie", async ({ app, signup }) => {
  const { cookie } = await signup()
  const cookieName = cookie.split("=")[0]

  const response = await app.inject({ url: protectedURL, headers: { cookie: `${cookieName}=invalid` } })

  expect(response.statusCode).toBe(401)
})

test("the protected route extends a session near expiry and returns the refreshed cookie", async ({
  app,
  database,
  signup,
}) => {
  const { cookie, token, userId } = await signup()
  const [sessions] = await database.query(
    `UPDATE "session" SET "expiresAt" = NOW() + INTERVAL '1 hour' WHERE "token" = $1 RETURNING "id", "expiresAt"`,
    [token]
  )
  expect(sessions).toHaveLength(1)

  const response = await app.inject({ url: protectedURL, headers: { cookie } })

  expect(response.statusCode).toBe(200)
  expect(response.json()).toStrictEqual({ user: { id: userId } })
  expect(response.cookies).toContainEqual(expect.objectContaining({ name: cookie.split("=")[0] }))
  const refreshed = await database.query('SELECT "expiresAt" FROM "session" WHERE "id" = $1', [sessions[0].id])
  expect(new Date(refreshed[0].expiresAt).getTime()).toBeGreaterThan(new Date(sessions[0].expiresAt).getTime())
})

test.for([protectedURL, "/api/auth/get-session"])(
  "%s returns 500 when the database is unavailable",
  async (url, { signup, unavailableApp }) => {
    const { cookie } = await signup()

    const response = await unavailableApp.inject({ url, headers: { cookie } })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toEqual({ error: "Internal Server Error" })
  }
)
