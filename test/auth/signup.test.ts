import { expect } from "vitest"
import { cookieHeader, test } from "../fixtures/app"

const signupURL = "/api/auth/sign-up/email"
const credentials = { name: "Signup Test", password: "test-password-123" }

test("email signup persists a user and hashed password and creates a usable session", async ({
  app,
  database,
  email,
}) => {
  const response = await app.inject({ method: "POST", url: signupURL, payload: { ...credentials, email } })

  expect(response.statusCode).toBe(200)
  const { user } = response.json()
  expect(user).toMatchObject({ id: expect.any(String), email, name: credentials.name })

  const users = await database.query('SELECT id, name, email FROM "user" WHERE email = $1', [email])
  expect(users).toEqual([{ id: user.id, email, name: credentials.name }])
  const accounts = await database.query('SELECT password FROM "account" WHERE "userId" = $1', [user.id])
  expect(accounts).toHaveLength(1)
  expect(accounts[0].password).toEqual(expect.any(String))
  expect(accounts[0].password).toBeTruthy()
  expect(accounts[0].password).not.toBe(credentials.password)

  const session = await app.inject({ url: "/api/auth/get-session", headers: { cookie: cookieHeader(response) } })
  expect(session.statusCode).toBe(200)
  expect(session.json().user).toMatchObject({ id: user.id, email })
})

test("email signup rejects an existing email without creating another user", async ({
  app,
  database,
  email,
  signup,
}) => {
  const { userId, password } = await signup()

  const duplicate = await app.inject({
    method: "POST",
    url: signupURL,
    payload: { name: credentials.name, email, password },
  })

  expect(duplicate.statusCode).toBe(422)
  const users = await database.query('SELECT id FROM "user" WHERE email = $1', [email])
  expect(users).toEqual([{ id: userId }])
})

test("concurrent signups for the same email create one user", async ({ app, database, email }) => {
  const request = { method: "POST" as const, url: signupURL, payload: { ...credentials, email } }

  const responses = await Promise.all([app.inject(request), app.inject(request)])

  expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([200, 422])
  const created = responses.find(({ statusCode }) => statusCode === 200)?.json()
  const users = await database.query('SELECT id FROM "user" WHERE email = $1', [email])
  expect(users).toEqual([{ id: created.user.id }])
  const accounts = await database.query('SELECT id FROM "account" WHERE "userId" = $1', [created.user.id])
  expect(accounts).toHaveLength(1)
})

test.for([
  { reason: "an invalid email", overrides: { malformedEmail: true } },
  { reason: "a short password", overrides: { password: "short" } },
  { reason: "a missing name", overrides: { name: undefined } },
])(
  "email signup rejects $reason without creating a user",
  async ({ overrides }, { app, database, email, invalidEmail }) => {
    const { malformedEmail, ...fields } = overrides
    const submittedEmail = malformedEmail ? invalidEmail : email
    const response = await app.inject({
      method: "POST",
      url: signupURL,
      payload: { ...credentials, ...fields, email: submittedEmail },
    })

    expect(response.statusCode).toBe(400)
    const users = await database.query('SELECT id FROM "user" WHERE email = $1', [submittedEmail])
    expect(users).toEqual([])
  }
)
