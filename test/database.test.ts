import { expect, test } from "vitest"
import { readTestDatabaseURL } from "./database"

test("test database URL uses the local default when omitted", () => {
  expect(readTestDatabaseURL({ DATABASE_URL: "postgresql://prod:prod@example.com/prod" })).toBe(
    "postgresql://meet_room:meet_room@127.0.0.1:5433/meet_room_test"
  )
})

test("test database URL accepts an explicit local test database", () => {
  const url = "postgresql://user:password@localhost:15433/meet_room_test"
  expect(readTestDatabaseURL({ TEST_DATABASE_URL: url })).toBe(url)
})

test.each([
  "",
  "not-a-url",
  "postgresql://user:password@example.com/meet_room_test",
  "postgresql://user:password@localhost:5433/meet_room",
  "postgresql://user:password@localhost/meet_room_test",
  "postgresql://localhost:5433/meet_room_test",
  "postgresql://user:password@localhost:5433/meet_room_test?host=example.com",
  "postgresql://user:password@localhost:5433/meet_room_test?dbname=meet_room",
  "postgresql://user:password@localhost:5433/meet_room_test#fragment",
])("test database URL rejects unsafe configuration (%s)", (url) => {
  expect(() => readTestDatabaseURL({ TEST_DATABASE_URL: url })).toThrow("TEST_DATABASE_URL must target")
})
