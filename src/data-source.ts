import { join } from "node:path"
import { DataSource } from "typeorm"

export function createDataSource(
  url = process.env.DATABASE_URL ?? "postgresql://meet_room:meet_room@127.0.0.1:5432/meet_room"
): DataSource {
  if (!url) {
    throw new Error("DATABASE_URL is required")
  }

  return new DataSource({
    type: "postgres",
    url,
    synchronize: false,
    installExtensions: false,
    migrations: [join(__dirname, "migrations", "*.js")],
  })
}
