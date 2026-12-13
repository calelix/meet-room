# meet-room-api

회의실 예약을 위한 백엔드 API입니다.

## 기술 스택

- 언어·런타임 : TypeScript 7, Node.js 26 LTS
- API·문서 : Fastify 5, OpenAPI, Swagger UI
- 인증 : Better Auth
- 데이터베이스·ORM : PostgreSQL 19, TypeORM
- 테스트 : Vitest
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
3. 환경 변수 예시 파일을 복사하고 `openssl rand -base64 32`로 생성한 값을 `.env`의 `BETTER_AUTH_SECRET`에 입력합니다.
   ```sh
    cp .env.example .env
    openssl rand -base64 32
   ```
4. 데이터베이스 마이그레이션을 적용하고 API 서버를 실행합니다.
   ```sh
    pnpm migration:run
    pnpm start
   ```
5. API 엔드포인트를 확인합니다.
   - Swagger UI `http://127.0.0.1:3001/docs`
   - Health check `http://127.0.0.1:3001/health`
6. API를 종료한 뒤 Compose 컨테이너와 네트워크, PostgreSQL 데이터 볼륨을 삭제합니다.
   ```sh
    docker compose -f docker/docker-compose.yml down -v
   ```

## 테스트

1. 테스트를 위한 PostgreSQL 컨테이너를 시작합니다.
   ```sh
    docker compose -f docker/docker-compose.yml --profile test up -d test-db
   ```


2. 원하는 명령으로 테스트를 실행합니다.
   ```sh
    pnpm test                                 # 전체 테스트
    pnpm test:unit                            # 단위 테스트
    pnpm test:integration                     # 통합 테스트
    pnpm test:watch                           # 단위 테스트 감시 모드
    pnpm exec vitest run test/config.test.ts  # 개별 테스트 파일 실행
   ```
3. 테스트 데이터베이스 컨테이너를 중지하고 제거합니다.
   ```sh
    docker compose -f docker/docker-compose.yml --profile test rm -sf test-db
   ```
