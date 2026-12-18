import { expect, vi } from "vitest"
import { test } from "./fixtures/app"

test("GET /health checks the test PostgreSQL database", async ({ app }) => {
  const response = await app.inject("/health")

  expect(response.statusCode).toBe(200)
  expect(response.json()).toEqual({ status: "ok" })
})

test("GET /health returns 503 when the database is unavailable", async ({ uninitializedApp }) => {
  const response = await uninitializedApp.inject("/health")

  expect(response.statusCode).toBe(503)
  expect(response.json()).toEqual({
    code: "SERVICE_UNAVAILABLE",
    message: "The service is unavailable.",
  })
})

test("GET /health returns 503 when a query fails on an initialized database", async ({ app, database }) => {
  const query = vi.spyOn(database, "query").mockRejectedValueOnce(new Error("query failed"))
  const response = await app.inject("/health")

  expect(query).toHaveBeenCalledWith("SELECT 1")
  expect(response.statusCode).toBe(503)
  expect(response.json()).toEqual({
    code: "SERVICE_UNAVAILABLE",
    message: "The service is unavailable.",
  })
  query.mockRestore()
})

test("OpenAPI documents the health endpoint", async ({ uninitializedApp }) => {
  const response = await uninitializedApp.inject("/docs/json")

  expect(response.statusCode).toBe(200)
  const spec = response.json()
  expect(spec.openapi).toBe("3.2.1")
  expect(spec.paths["/health"].get.responses["200"]).toBeTruthy()
  const unavailable = spec.paths["/health"].get.responses["503"].content["application/json"].schema
  expect(unavailable.properties).toEqual({ code: expect.any(Object), message: expect.any(Object) })
  expect(unavailable.required).toEqual(expect.arrayContaining(["code", "message"]))
})
