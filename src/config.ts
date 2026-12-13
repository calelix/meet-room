export function readAuthConfig(env: NodeJS.ProcessEnv): { baseURL: string; secret: string } {
  const baseURL = env.BETTER_AUTH_URL ?? `http://127.0.0.1:${env.PORT ?? 3001}`
  const secret = env.BETTER_AUTH_SECRET
  if (!secret || secret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must be at least 32 characters")
  }

  const authURL = new URL(baseURL)
  if (authURL.protocol !== "http:" && authURL.protocol !== "https:") {
    throw new Error("BETTER_AUTH_URL must be an HTTP or HTTPS URL")
  }

  return { baseURL, secret }
}
