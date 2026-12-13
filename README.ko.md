# meet-room

회의실 예약을 위한 백엔드 API입니다.

## 기술 스택

- 언어·런타임 : TypeScript 7, Node.js 26
- API·문서 : Fastify 5, OpenAPI, Swagger UI
- 데이터베이스·ORM : PostgreSQL 19, TypeORM
- 패키지 관리 : pnpm 12.28.0
- 로컬 컨테이너 : Docker

## 로컬 실행

1. 저장소 루트에서 의존성을 설치합니다.

   ```sh
   pnpm install
   ```

2. PostgreSQL을 백그라운드에서 시작하고 `db` 컨테이너의 상태를 확인합니다.

   ```sh
   docker compose -f docker/docker-compose.yml up -d
   docker compose -f docker/docker-compose.yml ps
   ```

3. TypeScript를 빌드하고 API 서버를 실행합니다.

   ```sh
   pnpm start
   ```

4. 브라우저에서 API 문서와 서버 상태를 확인합니다.

   - Swagger UI `http://127.0.0.1:3001/docs`
   - Health check `http://127.0.0.1:3001/health`

5. API를 종료한 뒤 Compose 컨테이너와 네트워크, PostgreSQL 데이터 볼륨을 삭제합니다.

   ```sh
   docker compose -f docker/docker-compose.yml down -v
   ```
