const defaultURL = "postgresql://meet_room:meet_room@127.0.0.1:5433/meet_room_test"

export function readTestDatabaseURL(env: NodeJS.ProcessEnv = process.env): string {
  const url = URL.parse(env.TEST_DATABASE_URL ?? defaultURL)
  if (
    !url ||
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    !url.port ||
    !url.username ||
    !url.password ||
    url.pathname !== "/meet_room_test" ||
    /[?#]/.test(url.href)
  ) {
    throw new Error("TEST_DATABASE_URL must target the local meet_room_test PostgreSQL database without URL options")
  }

  return url.href
}
