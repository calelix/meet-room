import { expect } from "vitest"
import { test } from "../fixtures/app"

test("OpenAPI exposes the supported auth operations without the wildcard route", async ({ uninitializedApp }) => {
  const response = await uninitializedApp.inject("/docs/json")

  expect(response.statusCode).toBe(200)
  const { paths } = response.json()
  expect(paths["/health"].get.responses).toHaveProperty("200")
  expect(paths).not.toHaveProperty("/api/auth/*")
  expect(paths).not.toHaveProperty("/api/auth/{*}")
  expect(paths["/api/auth/sign-up/email"]).toHaveProperty("post")
  expect(paths["/api/auth/sign-in/email"]).toHaveProperty("post")
  expect(paths["/api/auth/get-session"]).toHaveProperty("get")
  expect(paths["/api/auth/sign-out"]).toHaveProperty("post")
})

test("OpenAPI describes auth request and response contracts", async ({ uninitializedApp }) => {
  const response = await uninitializedApp.inject("/docs/json")
  const spec = response.json()
  const signup = spec.paths["/api/auth/sign-up/email"].post
  const login = spec.paths["/api/auth/sign-in/email"].post
  const session = spec.paths["/api/auth/get-session"].get
  const logout = spec.paths["/api/auth/sign-out"].post

  for (const [operation, required] of [
    [signup, ["name", "email", "password"]],
    [login, ["email", "password"]],
  ] as const) {
    expect(operation.requestBody.required).toBe(true)
    for (const contentType of ["application/json", "application/x-www-form-urlencoded"]) {
      expect(operation.requestBody.content[contentType].schema.required).toEqual(expect.arrayContaining([...required]))
    }
    expect(operation.responses["200"].headers).toHaveProperty("Set-Cookie")
    expect(operation.responses).toHaveProperty("400")
  }
  expect(signup.responses).toHaveProperty("422")
  expect(login.responses).toHaveProperty("401")
  expect(session.responses["200"].content["application/json"].schema.anyOf).toEqual(
    expect.arrayContaining([expect.objectContaining({ enum: [null] })])
  )
  expect(logout.responses["200"].headers).toHaveProperty("Set-Cookie")
  expect(spec.components.securitySchemes.sessionCookie).toMatchObject({ type: "apiKey", in: "cookie" })
  expect(session.security).toEqual(expect.arrayContaining([{ sessionCookie: [] }, {}]))
  expect(logout.security).toEqual(expect.arrayContaining([{ sessionCookie: [] }, {}]))
})
