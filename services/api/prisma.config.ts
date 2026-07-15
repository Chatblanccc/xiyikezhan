import { defineConfig } from 'prisma/config'

const databaseUrl =
  process.env.DATABASE_URL ??
  (process.env.NODE_ENV === 'production'
    ? (() => {
        throw new Error('DATABASE_URL is required in production')
      })()
    : 'mysql://xiyi:xiyi@127.0.0.1:3306/xiyi')

// Prisma skips legacy .env loading when a config file is present. Expose the
// resolved URL so schema-level env("DATABASE_URL") remains valid for CLI tools.
process.env.DATABASE_URL = databaseUrl

export default defineConfig({
  engine: 'classic',
  schema: 'prisma/schema.prisma',
  datasource: {
    url: databaseUrl,
  },
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
})
