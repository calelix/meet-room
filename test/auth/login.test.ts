import { expect } from "vitest"
import { authOptions, cookieHeader, test } from "../fixtures/app"

const loginURL = "/api/auth/sign-in/email"

test("email login creates a session for the existing user", async ({ app, signup }) => {
  const { email, password, userId } = await signup()

  const response = await app.inject({ method: "POST", url: loginURL, payload: { email, password } })

  expect(response.statusCode).toBe(200)
  expect(response.json().user.id).toBe(userId)
  const session = await app.inject({ url: "/test/session", headers: { cookie: cookieHeader(response) } })
  expect(session.statusCode).toBe(200)
  expect(session.json()).toStrictEqual({ user: { id: userId } })
})

test("email login rejects an incorrect password", async ({ app, signup }) => {
  const { email } = await signup()

  const response = await app.inject({ method: "POST", url: loginURL, payload: { email, password: "wrong-password" } })

  expect(response.statusCode).toBe(401)
  expect(response.headers["set-cookie"]).toBeUndefined()
})

test("email signup and login preserve URL-encoded form values", async ({ app, email }) => {
  const headers = { "content-type": "application/x-www-form-urlencoded", origin: authOptions.baseURL }
  const credentials = { email, password: "form +&=% café" }
  const name = "Room + booking & café"
  const signup = await app.inject({
    method: "POST",
    url: "/api/auth/sign-up/email",
    headers,
    payload: new URLSearchParams({ ...credentials, name }).toString(),
  })

  expect(signup.statusCode).toBe(200)
  expect(signup.json().user).toMatchObject({ email, name })

  const login = await app.inject({
    method: "POST",
    url: loginURL,
    headers: { ...headers, "content-type": "application/x-www-form-urlencoded; charset=UTF-8" },
    payload: new URLSearchParams(credentials).toString(),
  })

  expect(login.statusCode).toBe(200)
  expect(login.json().user.id).toBe(signup.json().user.id)
})
