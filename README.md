# meet-room

A backend API for booking meeting rooms.

## Tech stack

- Language and runtime: TypeScript 7, Node.js 26
- API and documentation: Fastify 5, OpenAPI, Swagger UI
- Database and ORM: PostgreSQL 19, TypeORM
- Package manager: pnpm 12.28.0
- Local containers: Docker

## Run locally

1. Install dependencies from the repository root.

   ```sh
   pnpm install
   ```

2. Start PostgreSQL in the background and check the status of the `db` container.

   ```sh
   docker compose -f docker/docker-compose.yml up -d
   docker compose -f docker/docker-compose.yml ps
   ```

3. Compile the TypeScript code and start the API server.

   ```sh
   pnpm start
   ```

4. Open the API documentation and check the server status in your browser.

   - Swagger UI `http://127.0.0.1:3001/docs`
   - Health check `http://127.0.0.1:3001/health`

5. Stop the API server, then remove the Compose containers and network along with the PostgreSQL data volume.

   ```sh
   docker compose -f docker/docker-compose.yml down -v
   ```
