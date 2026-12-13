import { expect } from "vitest"
import { authOptions, test } from "../fixtures/app"

const logoutURL = "/api/auth/sign-out"

test("logout revokes the session for both protected and public session routes", async ({ app, signup }) => {
  const { cookie } = await signup()

  const response = await app.inject({
    method: "POST",
    url: logoutURL,
    headers: { cookie, origin: authOptions.baseURL },
  })

  expect(response.statusCode).toBe(200)
  const protectedRoute = await app.inject({ url: "/test/session", headers: { cookie } })
  expect(protectedRoute.statusCode).toBe(401)
  const session = await app.inject({ url: "/api/auth/get-session", headers: { cookie } })
  expect(session.statusCode).toBe(200)
  expect(session.json()).toBeNull()
})

test("logout and the protected route forward separate expired Set-Cookie headers", async ({ app, signup }) => {
  const { cookie } = await signup()
  const cookieName = cookie.split("=")[0]
  const logout = await app.inject({
    method: "POST",
    url: logoutURL,
    headers: { cookie, origin: authOptions.baseURL },
  })
  const protectedRoute = await app.inject({ url: "/test/session", headers: { cookie } })

  for (const response of [logout, protectedRoute]) {
    expect(response.headers["set-cookie"]).toEqual(expect.any(Array))
    expect(response.cookies.length).toBeGreaterThan(1)
    expect(new Set(response.cookies.map(({ name }) => name)).size).toBe(response.cookies.length)
    expect(response.cookies).toContainEqual(expect.objectContaining({ name: cookieName }))
    for (const entry of response.cookies) {
      expect(entry).toMatchObject({ value: "", maxAge: 0 })
    }
  }
})
