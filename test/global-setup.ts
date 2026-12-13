import type { TestProject } from "vitest/node" with { "resolution-mode": "import" }
import { createDataSource } from "../src/data-source"
import { readTestDatabaseURL } from "./database"

declare module "vitest" {
  interface ProvidedContext {
    testDatabaseURL: string
  }
}

export default async function setup(project: TestProject) {
  const url = readTestDatabaseURL()
  const { migrations } = await import("./migrations.mjs")
  const database = createDataSource(url).setOptions({ migrations })

  try {
    await database.initialize()
    if (database.migrations.length === 0) throw new Error("No source migrations found for database tests")
    const connection = database.createQueryRunner()
    try {
      await connection.query("SELECT pg_advisory_lock(hashtext($1))", ["meet-room-test-migrations"])
      await database.runMigrations()
    } finally {
      await connection.release()
    }
  } finally {
    if (database.isInitialized) await database.destroy()
  }

  project.provide("testDatabaseURL", url)
}
