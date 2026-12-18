import type { OpenAPIV3_2 } from "@fastify/swagger"

const tags = ["Authentication"]
const optionalSession: Record<string, string[]>[] = [{ sessionCookie: [] }, {}]
const dateTime = { type: "string", format: "date-time" } as const
const nullableString = { anyOf: [{ type: "string" as const }, { enum: [null] }] }
const user = { $ref: "#/components/schemas/User" }
const sessionToken = { type: "string", description: "Session identification token" } as const

const credentials = { email: "guest@example.com", password: "example-password-123" }
const signUpExample = { name: "Booking user", ...credentials }
const signInProperties = {
  email: { type: "string", format: "email", description: "User email address" },
  password: { type: "string", format: "password", maxLength: 128, description: "Account password" },
  callbackURL: { type: "string", description: "Relative path or trusted URL to redirect to after login" },
} as const
const signUpProperties = {
  ...signInProperties,
  name: { type: "string", description: "User name" },
  password: { ...signInProperties.password, minLength: 8, description: "Password between 8 and 128 characters" },
  image: { type: "string", description: "Profile image URL" },
  callbackURL: { type: "string", description: "Relative path or trusted URL for email verification" },
} as const
const rememberMe = {
  type: "boolean",
  default: true,
  description: "If false, the cookie expires when the browser session ends.",
} as const

function authError(description: string) {
  return { description, content: { "application/json": { schema: { $ref: "#/components/schemas/AuthError" } } } }
}

const invalidOrigin = authError("The request origin or callback URL is not trusted.")
const rateLimited = authError("The request rate limit was exceeded.")
const serverError = authError("A server error occurred while processing the authentication request.")

export function authOpenApi(baseURL: string): Pick<OpenAPIV3_2.Document, "components" | "paths"> {
  const secure = new URL(baseURL).protocol === "https:"
  const cookieName = secure ? "__Secure-better-auth.session_token" : "better-auth.session_token"
  const cookieAttributes = `Path=/; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`
  const sessionCookie = {
    "Set-Cookie": {
      description: "Sets a signed session cookie in the browser.",
      schema: { type: "string" as const },
      example: `${cookieName}=<signed-token>; Max-Age=604800; ${cookieAttributes}`,
    },
  }

  return {
    components: {
      securitySchemes: {
        sessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: cookieName,
          description:
            "Issued in the Set-Cookie header of a sign-up or sign-in response. When Swagger UI runs on the same origin, the browser automatically sends the cookie with subsequent requests.",
        },
      },
      schemas: {
        User: {
          type: "object",
          required: ["id", "name", "email", "emailVerified", "createdAt", "updatedAt"],
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            email: { type: "string", format: "email" },
            emailVerified: { type: "boolean" },
            image: nullableString,
            createdAt: dateTime,
            updatedAt: dateTime,
          },
        },
        Session: {
          type: "object",
          required: ["id", "userId", "token", "expiresAt", "createdAt", "updatedAt"],
          properties: {
            id: { type: "string" },
            userId: { type: "string" },
            token: sessionToken,
            expiresAt: dateTime,
            createdAt: dateTime,
            updatedAt: dateTime,
            ipAddress: nullableString,
            userAgent: nullableString,
          },
        },
        AuthError: {
          type: "object",
          anyOf: [{ required: ["message"] }, { required: ["error"] }],
          properties: {
            code: { type: "string" },
            message: { type: "string" },
            statusCode: { type: "integer" },
            error: { type: "string" },
          },
        },
      },
    },
    paths: {
      "/api/auth/sign-up/email": {
        post: {
          tags,
          operationId: "signUpEmail",
          summary: "Email sign-up",
          description:
            "Creates an email account and signs in immediately. Use a different example email for each sign-up.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name", "email", "password"],
                  properties: { ...signUpProperties, rememberMe },
                },
                example: signUpExample,
              },
              "application/x-www-form-urlencoded": {
                schema: { type: "object", required: ["name", "email", "password"], properties: signUpProperties },
                example: signUpExample,
              },
            },
          },
          responses: {
            200: {
              description: "The account was created and a session cookie was issued.",
              headers: sessionCookie,
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["token", "user"],
                    properties: { token: sessionToken, user },
                  },
                },
              },
            },
            400: authError("Required input is missing, or the email format or password length is invalid."),
            403: invalidOrigin,
            415: authError("Unsupported request body format."),
            422: authError("The email is already registered or the account could not be created."),
            429: rateLimited,
            500: serverError,
          },
        },
      },
      "/api/auth/sign-in/email": {
        post: {
          tags,
          operationId: "signInEmail",
          summary: "Email sign-in",
          description: "Verifies the registered email and password and creates a session.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["email", "password"],
                  properties: { ...signInProperties, rememberMe },
                },
                example: credentials,
              },
              "application/x-www-form-urlencoded": {
                schema: { type: "object", required: ["email", "password"], properties: signInProperties },
                example: credentials,
              },
            },
          },
          responses: {
            200: {
              description: "Sign-in succeeded and a session cookie was issued.",
              headers: {
                ...sessionCookie,
                Location: {
                  description: "Redirect destination returned when callbackURL is supplied.",
                  schema: { type: "string" },
                },
              },
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["token", "user", "redirect"],
                    properties: {
                      token: sessionToken,
                      user,
                      redirect: { type: "boolean", description: "True if a redirect destination is present." },
                      url: {
                        type: "string",
                        description: "Redirect destination returned when callbackURL is supplied",
                      },
                    },
                  },
                },
              },
            },
            400: authError("Required input is missing, or the email format or password length is invalid."),
            401: authError("The email or password is incorrect, or a session could not be created."),
            403: invalidOrigin,
            415: authError("Unsupported request body format."),
            429: rateLimited,
            500: serverError,
          },
        },
      },
      "/api/auth/get-session": {
        get: {
          tags,
          operationId: "getSession",
          summary: "Get current session",
          description:
            "Returns session and user information for a valid session cookie. Returns 200 and null when there is no valid session.",
          security: optionalSession,
          parameters: [
            {
              name: "disableRefresh",
              in: "query",
              description: "Send true to retrieve the session without refreshing it. Omit to use the default behavior.",
              schema: { type: "boolean", enum: [true] },
            },
          ],
          responses: {
            200: {
              description: "Session and user information, or null",
              headers: {
                "Set-Cookie": {
                  description: "Returned when refreshing the session or clearing an expired cookie.",
                  schema: { type: "string" },
                },
              },
              content: {
                "application/json": {
                  schema: {
                    anyOf: [
                      {
                        type: "object",
                        required: ["session", "user"],
                        properties: { session: { $ref: "#/components/schemas/Session" }, user },
                      },
                      { enum: [null] },
                    ],
                  },
                  examples: { signedOut: { summary: "No valid session", value: null } },
                },
              },
            },
            401: authError("The session was deleted during refresh."),
            429: rateLimited,
            500: serverError,
          },
        },
      },
      "/api/auth/sign-out": {
        post: {
          tags,
          operationId: "signOut",
          summary: "Sign out",
          description: "Deletes the current session and expires its cookie. Requests without a session also succeed.",
          security: optionalSession,
          responses: {
            200: {
              description: "The sign-out request was processed.",
              headers: {
                "Set-Cookie": {
                  description: "Expires the session cookie and related cookies in separate Set-Cookie headers.",
                  schema: { type: "string" },
                  example: `${cookieName}=; Max-Age=0; ${cookieAttributes}`,
                },
              },
              content: {
                "application/json": {
                  schema: { type: "object", required: ["success"], properties: { success: { const: true } } },
                  example: { success: true },
                },
              },
            },
            403: invalidOrigin,
            429: rateLimited,
            500: serverError,
          },
        },
      },
    },
  }
}
