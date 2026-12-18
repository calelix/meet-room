import { defaultExclude, defineConfig } from "vitest/config"

const unitTests = ["test/config.test.ts", "test/database.test.ts", "test/rooms-input.test.ts"]

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: unitTests,
        },
      },
      {
        test: {
          name: "integration",
          include: ["test/**/*.test.ts"],
          exclude: [...defaultExclude, ...unitTests],
          globalSetup: "./test/global-setup.ts",
        },
      },
    ],
  },
})
