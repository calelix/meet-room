import { expect, test } from "vitest"
import { readAuthConfig } from "../src/config"

const secret = "test-secret-with-at-least-32-characters"

test("auth config uses the server port when the URL is omitted", () => {
  expect(readAuthConfig({ BETTER_AUTH_SECRET: secret })).toEqual({ baseURL: "http://127.0.0.1:3001", secret })
  expect(readAuthConfig({ BETTER_AUTH_SECRET: secret, PORT: "4321" })).toEqual({
    baseURL: "http://127.0.0.1:4321",
    secret,
  })
})

test("auth config prefers an explicit URL over the server port", () => {
  expect(readAuthConfig({ BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: "https://example.com", PORT: "4321" })).toEqual({
    baseURL: "https://example.com",
    secret,
  })
})

test.each([undefined, "", "short"])("auth config rejects an invalid secret (%s)", (invalidSecret) => {
  expect(() => readAuthConfig({ BETTER_AUTH_SECRET: invalidSecret })).toThrow(
    "BETTER_AUTH_SECRET must be at least 32 characters"
  )
})

test("auth config rejects invalid or unsupported URLs", () => {
  expect(() => readAuthConfig({ BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: "example.com" })).toThrow("Invalid URL")
  expect(() => readAuthConfig({ BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: "ftp://example.com" })).toThrow(
    "BETTER_AUTH_URL must be an HTTP or HTTPS URL"
  )
})
