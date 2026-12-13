import type { MigrationInterface } from "typeorm"

declare global {
  interface ImportMeta {
    glob(pattern: string, options: { eager: true }): Record<string, Record<string, new () => MigrationInterface>>
  }
}

const modules = import.meta.glob("../src/migrations/*.ts", { eager: true })

export const migrations = Object.values(modules).flatMap((module) => Object.values(module))
