import assert from "node:assert/strict"
import test from "node:test"
import { buildApp } from "../src/app"
import { createDataSource } from "../src/data-source"

test("GET /health checks the test PostgreSQL database", async (t) => {
  const database = createDataSource(
    process.env.TEST_DATABASE_URL ?? "postgresql://meet_room:meet_room@127.0.0.1:5433/meet_room_test"
  )
  const app = await buildApp(database)
  t.after(() => app.close())
  await database.initialize()
  await database.runMigrations()

  const response = await app.inject("/health")

  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), { status: "ok" })
})

test("GET /health returns 503 when the database is unavailable", async (t) => {
  const app = await buildApp(createDataSource("postgresql://unused:unused@127.0.0.1/unused"))
  t.after(() => app.close())

  const response = await app.inject("/health")

  assert.equal(response.statusCode, 503)
  assert.deepEqual(response.json(), { status: "unavailable" })
})

test("OpenAPI documents the health endpoint", async (t) => {
  const app = await buildApp(createDataSource("postgresql://unused:unused@127.0.0.1/unused"))
  t.after(() => app.close())

  const response = await app.inject("/docs/json")

  assert.equal(response.statusCode, 200)
  const spec = response.json()
  assert.equal(spec.openapi, "3.2.1")
  assert.ok(spec.paths["/health"].get.responses["200"])
  assert.ok(spec.paths["/health"].get.responses["503"])
})
