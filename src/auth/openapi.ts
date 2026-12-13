import type { OpenAPIV3_2 } from "@fastify/swagger"

const tags = ["인증"]
const optionalSession: Record<string, string[]>[] = [{ sessionCookie: [] }, {}]
const dateTime = { type: "string", format: "date-time" } as const
const nullableString = { anyOf: [{ type: "string" as const }, { enum: [null] }] }
const user = { $ref: "#/components/schemas/User" }
const sessionToken = { type: "string", description: "세션 식별 토큰" } as const

const credentials = { email: "guest@example.com", password: "example-password-123" }
const signUpExample = { name: "예약 사용자", ...credentials }
const signInProperties = {
  email: { type: "string", format: "email", description: "사용자 이메일 주소" },
  password: { type: "string", format: "password", maxLength: 128, description: "계정 비밀번호" },
  callbackURL: { type: "string", description: "로그인 후 이동할 상대 경로 또는 신뢰된 URL" },
} as const
const signUpProperties = {
  ...signInProperties,
  name: { type: "string", description: "사용자 이름" },
  password: { ...signInProperties.password, minLength: 8, description: "8자 이상 128자 이하의 비밀번호" },
  image: { type: "string", description: "프로필 이미지 URL" },
  callbackURL: { type: "string", description: "이메일 인증에 사용할 상대 경로 또는 신뢰된 URL" },
} as const
const rememberMe = {
  type: "boolean",
  default: true,
  description: "false이면 브라우저 세션이 끝날 때 쿠키가 만료됩니다.",
} as const

function authError(description: string) {
  return { description, content: { "application/json": { schema: { $ref: "#/components/schemas/AuthError" } } } }
}

const invalidOrigin = authError("요청 출처 또는 콜백 URL을 신뢰할 수 없습니다.")
const rateLimited = authError("허용된 요청 횟수를 초과했습니다.")
const serverError = authError("인증 요청을 처리하는 중 서버 오류가 발생했습니다.")

export function authOpenApi(baseURL: string): Pick<OpenAPIV3_2.Document, "components" | "paths"> {
  const secure = new URL(baseURL).protocol === "https:"
  const cookieName = secure ? "__Secure-better-auth.session_token" : "better-auth.session_token"
  const cookieAttributes = `Path=/; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`
  const sessionCookie = {
    "Set-Cookie": {
      description: "서명된 세션 쿠키를 브라우저에 설정합니다.",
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
            "회원가입 또는 로그인 응답의 Set-Cookie로 발급됩니다. 같은 출처에서 Swagger UI를 실행하면 브라우저가 이후 요청에 쿠키를 자동으로 보냅니다.",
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
          summary: "이메일 회원가입",
          description: "이메일 계정을 만들고 즉시 로그인합니다. 예시 이메일은 가입할 때마다 다른 값으로 바꾸세요.",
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
              description: "계정이 생성되고 세션 쿠키가 발급되었습니다.",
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
            400: authError("필수 입력이 누락되었거나 이메일 형식 또는 비밀번호 길이가 올바르지 않습니다."),
            403: invalidOrigin,
            415: authError("지원하지 않는 요청 본문 형식입니다."),
            422: authError("이메일이 이미 등록되었거나 계정을 만들 수 없습니다."),
            429: rateLimited,
            500: serverError,
          },
        },
      },
      "/api/auth/sign-in/email": {
        post: {
          tags,
          operationId: "signInEmail",
          summary: "이메일 로그인",
          description: "등록된 이메일과 비밀번호를 확인하고 세션을 생성합니다.",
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
              description: "로그인에 성공했고 세션 쿠키가 발급되었습니다.",
              headers: {
                ...sessionCookie,
                Location: {
                  description: "callbackURL을 보낸 경우 반환하는 이동 경로입니다.",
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
                      redirect: { type: "boolean", description: "이동할 경로가 있으면 true입니다." },
                      url: { type: "string", description: "callbackURL을 보낸 경우 반환하는 이동 경로" },
                    },
                  },
                },
              },
            },
            400: authError("필수 입력이 누락되었거나 이메일 형식 또는 비밀번호 길이가 올바르지 않습니다."),
            401: authError("이메일이나 비밀번호가 일치하지 않거나 세션을 만들 수 없습니다."),
            403: invalidOrigin,
            415: authError("지원하지 않는 요청 본문 형식입니다."),
            429: rateLimited,
            500: serverError,
          },
        },
      },
      "/api/auth/get-session": {
        get: {
          tags,
          operationId: "getSession",
          summary: "현재 세션 조회",
          description:
            "유효한 세션 쿠키를 보내면 세션과 사용자 정보를 반환합니다. 유효한 세션이 없으면 200과 null을 반환합니다.",
          security: optionalSession,
          parameters: [
            {
              name: "disableRefresh",
              in: "query",
              description: "세션을 갱신하지 않고 조회하려면 true를 보냅니다. 기본 동작을 사용하려면 생략합니다.",
              schema: { type: "boolean", enum: [true] },
            },
          ],
          responses: {
            200: {
              description: "세션과 사용자 정보 또는 null",
              headers: {
                "Set-Cookie": {
                  description: "세션을 갱신하거나 만료된 쿠키를 제거할 때 반환됩니다.",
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
                  examples: { signedOut: { summary: "유효한 세션 없음", value: null } },
                },
              },
            },
            401: authError("갱신하는 동안 세션이 삭제되었습니다."),
            429: rateLimited,
            500: serverError,
          },
        },
      },
      "/api/auth/sign-out": {
        post: {
          tags,
          operationId: "signOut",
          summary: "로그아웃",
          description: "현재 세션을 삭제하고 쿠키를 만료시킵니다. 세션 없이 요청해도 성공으로 응답합니다.",
          security: optionalSession,
          responses: {
            200: {
              description: "로그아웃 요청이 처리되었습니다.",
              headers: {
                "Set-Cookie": {
                  description: "세션 쿠키와 관련 쿠키를 각각의 Set-Cookie 헤더로 만료시킵니다.",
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
