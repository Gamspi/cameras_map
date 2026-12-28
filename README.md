# Video Analytics & Camera Map

Full-stack сервис для работы с картой камер видеонаблюдения, загрузки и обработки видеозаписей, запуска фоновых анализов трафика/скорости и отслеживания статусов в реальном времени.

Сервис объединяет интерактивную карту камер (MapLibre GL), потоковую загрузку и валидацию MP4-файлов, поочерёдную (FIFO) обработку очереди задач на каждого пользователя в Celery, хранение видео и превью-кадров в MinIO, ротацию JWT-токенов и доставку событий через SSE.

## Технологический стек

| Слой | Технологии |
| :--- | :--- |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, Pydantic Settings, SQLAlchemy 2.0 (async/sync), Alembic |
| **База данных** | PostgreSQL 16 (`asyncpg` + `psycopg`, FTS / `pg_trgm` GIN-индексы, `JSONB`) |
| **Кэш / Брокер / Pub/Sub** | Redis 7 (GeoJSON-кэш в Hash, blacklist refresh-токенов, распределённые блокировки, Pub/Sub, Celery broker & result backend) |
| **Объектное хранилище** | MinIO (S3-совместимое хранилище для бакетов `videos` и `frames`) |
| **Медиа / Воркер** | Celery 5, `ffprobe` / `ffmpeg`, Pillow (определение времени суток по яркости кадра) |
| **Аутентификация** | PyJWT (access/refresh JWT, HS256), `pwdlib[argon2]` |
| **Frontend (FSD)** | React 18, TypeScript 5, Vite 6, React Router 6, TanStack Query 5, MapLibre GL 4, `@microsoft/fetch-event-source` |
| **Инфраструктура / Тесты** | Docker Compose, Nginx 1.27, Poetry, Pytest, `pytest-asyncio`, `httpx`, Black |

## Архитектура

```mermaid
flowchart LR
    Browser["Browser (React + MapLibre GL)"] --> Nginx["Nginx (:3000 -> :80)"]
    Nginx -->|"/api/* (streaming upload)"| API["FastAPI (:8000)"]
    Nginx -->|"/api/v1/events/stream (SSE)"| API

    API --> PG["PostgreSQL 16 (:5432)"]
    API --> Redis["Redis 7 (:6379)"]
    API --> MinIO["MinIO (:9000 / Console :9001)"]
    API -->|"enqueue task"| Redis

    Redis -->|"DB 1 (broker)"| Worker["Celery Worker (ffmpeg/ffprobe)"]
    Worker --> PG
    Worker --> MinIO
    Worker -->|"Lua lock + DB 0 Pub/Sub"| Redis

    Redis -->|"Pub/Sub -> StreamingResponse"| API
    API -->|"text/event-stream"| Browser
```

### Структура репозитория

```text
.
├── backend/
│   ├── alembic/                 # Миграции схемы БД
│   ├── scripts/
│   │   ├── init_minio.py        # Создание бакетов videos и frames
│   │   └── seed_cameras.py      # Сидинг 500 камер (490 активных, 10 архивных)
│   ├── src/
│   │   ├── api/                 # Зависимости и v1-роутеры (auth, cameras, videos, analyses, events, health)
│   │   ├── core/                # Конфиг, БД, безопасность, логирование, Redis-кэш
│   │   ├── data/                # SQLAlchemy-модели и репозитории
│   │   ├── domain/              # Бизнес-сервисы, мапперы, доменные исключения
│   │   ├── storage/             # Клиент MinIO и presigned URL
│   │   ├── tasks/               # Celery-задачи обработки видео и анализов
│   │   ├── utils/               # Вспомогательное форматирование
│   │   ├── celery_app.py        # Инициализация Celery
│   │   └── main.py              # Точка входа FastAPI
│   ├── tests/                   # unit, tasks, integration
│   ├── entrypoint.sh            # Миграции → MinIO → seed → uvicorn
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── app/                 # Провайдеры, роутинг, инициализация приложения
│   │   ├── pages/               # Страницы (карта, авторизация, профили/списки)
│   │   ├── widgets/             # Составные блоки интерфейса (карта, панели, таблицы)
│   │   ├── features/            # Пользовательские сценарии (фильтры, загрузка, анализы, auth)
│   │   ├── entities/            # Модели, API-запросы и UI-представления сущностей
│   │   └── shared/              # API-клиент, SSE, конфиг, переиспользуемые UI-компоненты
│   ├── nginx.conf               # Проксирование /api/, отключение буферизации для SSE и upload
│   └── package.json
├── .env.example
└── docker-compose.yaml
```

## Быстрый старт (Docker Compose)

1. Скопируйте файл с переменными окружения:

   ```bash
   cp .env.example .env
   ```

   В PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Соберите и запустите все сервисы:

   ```bash
   docker compose up -d --build
   ```

3. При старте контейнера `video_analytics_api` скрипт `backend/entrypoint.sh` автоматически выполняет:
   - `alembic upgrade head` — применение всех миграций PostgreSQL;
   - `python scripts/init_minio.py` — создание бакетов `videos` и `frames` в MinIO;
   - `python scripts/seed_cameras.py` — идемпотентное заполнение базы **500 камерами** (**490 активных** отображаются на карте и **10 архивных** исключаются из выборки GeoJSON);
   - запуск `uvicorn main:app` на порту `8000`.

4. Проверьте доступность сервисов:

   | Сервис | URL |
   | :--- | :--- |
   | **Frontend (Nginx)** | `http://localhost:3000` |
   | **Swagger UI (OpenAPI)** | `http://localhost:8000/docs` |
   | **ReDoc** | `http://localhost:8000/redoc` |
   | **Health Check** | `http://localhost:8000/api/v1/health` |
   | **MinIO Console** | `http://localhost:9001` (логин/пароль из `.env`, по умолчанию `minioadmin` / `minioadmin`) |

> **Совет при конфликте портов:** если порт `9000` уже занят другим контейнером MinIO, измените `MINIO_PORT` (и при необходимости `MINIO_PUBLIC_ENDPOINT`) в `.env`, например на `9002`, после чего перезапустите стек (`docker compose up -d`). Аналогично внешний порт фронтенда можно переопределить переменной `FRONTEND_PORT` (по умолчанию `3000`).

## Переменные окружения

Основные переменные определены в `.env.example` (приведены значения по умолчанию для локальной разработки):

| Группа | Переменная | Значение по умолчанию | Назначение |
| :--- | :--- | :--- | :--- |
| **Application** | `PORT` | `8000` | Порт FastAPI-сервера |
| | `DEBUG` | `false` | Режим отладки |
| | `ENVIRONMENT` | `development` | Окружение (`development` / `production`) |
| | `APP_NAME` | `Video Analytics & Camera Map` | Название сервиса в OpenAPI |
| | `API_V1_PREFIX` | `/api/v1` | Префикс REST API |
| | `LOG_LEVEL` | `INFO` | Уровень логирования |
| | `DOCS_URL` / `REDOC_URL` | `/docs` / `/redoc` | Пути документации |
| | `CORS_ORIGINS` | `["http://localhost:5173","http://localhost:3000","http://localhost"]` | Разрешённые origin'ы (JSON-список) |
| | `APP_TIMEZONE` | `Europe/Moscow` | Часовой пояс приложения |
| **Frontend** | `FRONTEND_PORT` | `3000` | Внешний порт Nginx/Frontend |
| **PostgreSQL** | `DB_HOST` / `DB_PORT` | `db` / `5432` | Хост и порт PostgreSQL |
| | `DB_USER` / `DB_PASSWORD` | `postgres` / `postgres` | Учётные данные БД (только для dev) |
| | `DB_NAME` | `video_analytics` | Имя базы данных |
| | `DATABASE_POOL_SIZE` | `20` | Размер пула соединений |
| **Redis & Celery** | `REDIS_PORT` | `6379` | Порт Redis |
| | `REDIS_URL` | `redis://redis:6379/0` | Кэш, блокировки, JWT blacklist и Pub/Sub |
| | `CELERY_BROKER_URL` | `redis://redis:6379/1` | Брокер задач Celery |
| | `CELERY_RESULT_BACKEND` | `redis://redis:6379/2` | Бэкенд результатов Celery |
| | `CELERY_CONCURRENCY` | `4` | Количество процессов воркера |
| **MinIO** | `MINIO_PORT` | `9000` | API-порт MinIO |
| | `MINIO_CONSOLE_PORT` | `9001` | Порт веб-консоли MinIO |
| | `MINIO_ENDPOINT` | `minio:9000` | Внутренний адрес для контейнеров |
| | `MINIO_PUBLIC_ENDPOINT` | `localhost:9000` | Публичный адрес для presigned URL |
| | `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` | `minioadmin` / `minioadmin` | Root-учётные данные контейнера MinIO |
| | `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | `minioadmin` / `minioadmin` | Ключи доступа клиента S3 |
| | `MINIO_SECURE` | `false` | Использовать HTTPS для MinIO |
| | `MINIO_BUCKET_VIDEOS` / `MINIO_BUCKET_FRAMES` | `videos` / `frames` | Бакеты для видео и превью-кадров |
| | `MINIO_API_CORS_ALLOW_ORIGIN` | `*` | Разрешённые CORS origin'ы для MinIO (presigned multipart upload и `ETag`) |
| **JWT Auth** | `JWT_SECRET_KEY` | `change-me-to-a-long-random-secret-key-at-least-32-chars` | Секрет подписи токенов (обязательно заменить вне dev) |
| | `JWT_ALGORITHM` | `HS256` | Алгоритм подписи JWT |
| | `ACCESS_TOKEN_EXPIRE_MINUTES` | `15` | Время жизни access-токена |
| | `REFRESH_TOKEN_EXPIRE_DAYS` | `30` | Время жизни refresh-токена |
| **Video & Processing** | `MAX_VIDEO_SIZE_BYTES` | `2147483648` | Лимит размера файла (2 ГБ) |
| | `UPLOAD_TMP_DIR` | `/tmp/video_uploads` | Временная директория для потоковой загрузки |
| | `FFPROBE_TIMEOUT_SEC` / `FFMPEG_TIMEOUT_SEC` | `30` / `60` | Таймауты вызова `ffprobe` и `ffmpeg` |
| | `TRACING_SIM_MIN_SEC` / `TRACING_SIM_MAX_SEC` | `3` / `6` | Длительность симуляции трассировки |
| | `ANALYSIS_SIM_MIN_SEC` / `ANALYSIS_SIM_MAX_SEC` | `2` / `5` | Длительность симуляции анализа |

## Ключевые инженерные решения

- **GeoJSON-кэш в Redis Hash с точечным обновлением:** каждая активная камера хранится отдельным полем в Redis Hash, поэтому изменение счётчика видео обновляется атомарно через `HSET`/`HDEL` для одной камеры без пересборки всей коллекции.
- **Потоковая валидация MP4:** загрузка идёт чанками по **1 МБ** на диск (в Nginx включён `proxy_request_buffering off`, лимит `2100m`), затем проверяются magic bytes контейнера (`ftyp`) и допустимые бренды (отклоняются MOV и сторонние форматы), после чего выполняется глубокая проверка метаданных через `ffprobe`.
- **FIFO-очередь Celery на пользователя:** обработка видео каждого автора сериализуется через Redis-блокировку с безопасным освобождением Lua-скриптом (compare-and-delete по токену владельца) и повторной проверкой очереди (`double-checked re-dispatch`), исключая гонки и «зависшие» видео.
- **Безопасное удаление во время `queued`/`run`:** удаление видео автором корректно очищает объекты в MinIO, пересчитывает счётчик камеры и публикует события `video.deleted` и `camera.updated`.
- **Определение `time_of_day`:** сначала анализируется метатег `creation_time` с учётом часового пояса (`APP_TIMEZONE`); при его отсутствии извлекается первый кадр (`ffmpeg`) и время суток определяется по средней яркости изображения через Pillow (`morning`, `day`, `evening`, `night`).
- **RFC 5987 для кириллических имён файлов:** при скачивании через presigned URL заголовок `Content-Disposition` формируется по стандарту RFC 5987, чтобы корректно сохранялись оригинальные имена на русском языке.
- **Single-flight ротация refresh-токенов:** повторное использование или одновременный запрос обновления одного и того же refresh-токена защищены атомарной операцией Redis `SET NX EX`, предотвращающей race condition и двойную выдачу пары токенов.
- **SSE с заголовком `Authorization`:** эндпоинт `/api/v1/events/stream` использует `text/event-stream` с `heartbeat` каждые 15 секунд и заголовком `X-Accel-Buffering: no`; на фронтенде подключение реализовано через `@microsoft/fetch-event-source`, что позволяет передавать Bearer-токен в заголовке (вместо query-параметров).

## Примеры запросов (`curl`)

> Примеры ниже рассчитаны на bash. В Windows PowerShell используйте `curl.exe` вместо `curl` и задавайте переменные через `$env:TOKEN = "..."` / `$TOKEN = "..."`.

### Health Check

```bash
curl -s http://localhost:8000/api/v1/health | jq .
```

### Аутентификация (`register`, `login`, `me`, `refresh`, `logout`)

```bash
# Регистрация (201 Created)
curl -s -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "full_name": "Иван Иванов",
    "password": "StrongPassword123",
    "organization": "Demo Lab"
  }'

# Вход (200 OK -> access_token, refresh_token, expires_in)
curl -s -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "StrongPassword123"
  }'

export ACCESS_TOKEN="<access_token>"
export REFRESH_TOKEN="<refresh_token>"

# Профиль текущего пользователя и последние видео
curl -s http://localhost:8000/api/v1/me \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Ротация пары токенов
curl -s -X POST http://localhost:8000/api/v1/auth/refresh \
  -H "Content-Type: application/json" \
  -d "{\"refresh_token\": \"$REFRESH_TOKEN\"}"

# Выход (отзыв refresh-токена, 204 No Content)
curl -i -X POST http://localhost:8000/api/v1/auth/logout \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"refresh_token\": \"$REFRESH_TOKEN\"}"
```

### Камеры

```bash
# GeoJSON всех активных камер или по bounding box (minLon,minLat,maxLon,maxLat)
curl -s "http://localhost:8000/api/v1/cameras/geojson?bbox=37.35,55.50,37.86,55.92" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Доступные значения фильтров (модели, типы, классы)
curl -s http://localhost:8000/api/v1/filters/cameras \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Поиск (FTS q), фильтрация, группировка по месту и пагинация
curl -s "http://localhost:8000/api/v1/cameras?q=Ленинградское&videos_from=0&model=Стрелка-М&camera_type_cd=1&camera_class_cd=2&group_by_place=true&offset=0&limit=20" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Детали конкретной камеры
export CAMERA_ID="<camera_uuid>"
curl -s "http://localhost:8000/api/v1/cameras/$CAMERA_ID" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

### Видео

```bash
# Мульти-загрузка MP4 (202 Accepted)
curl -s -X POST "http://localhost:8000/api/v1/cameras/$CAMERA_ID/videos" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -F "files=@./sample1.mp4" \
  -F "files=@./sample2.mp4"

# Список видео с фильтрами и сортировкой
curl -s "http://localhost:8000/api/v1/videos?camera_uuid=$CAMERA_ID&q=sample&date_from=2026-01-01&duration_from=5&time_of_day=day&tracing_status=done&sort=uploaded_at_desc&offset=0&limit=50" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Справочники фильтров для видео (авторы и т.д.)
curl -s http://localhost:8000/api/v1/filters/videos \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Детали видео
export VIDEO_ID=1
curl -s "http://localhost:8000/api/v1/videos/$VIDEO_ID" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Получить presigned URL для скачивания (RFC 5987 имя файла)
curl -s "http://localhost:8000/api/v1/videos/$VIDEO_ID/download" \
  -H "Authorization: Bearer $ACCESS_TOKEN"

# Удаление видео (доступно только автору, 204 No Content)
curl -i -X DELETE "http://localhost:8000/api/v1/videos/$VIDEO_ID" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

### Анализы

```bash
# Запуск анализа (type: "traffic" или "speed"; видео должно быть в статусе done)
curl -s -X POST "http://localhost:8000/api/v1/videos/$VIDEO_ID/analyses" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"type": "traffic"}'

# Список анализов по камере с фильтрацией
curl -s "http://localhost:8000/api/v1/cameras/$CAMERA_ID/analyses?type=traffic&status=done&offset=0&limit=50" \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

### SSE-поток событий

```bash
curl -N http://localhost:8000/api/v1/events/stream \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Accept: text/event-stream"
```

## Запуск тестов и проверки

### Backend (Poetry + Pytest)

```bash
cd backend
poetry install

# Unit-тесты
poetry run pytest tests/unit

# Тесты Celery-задач и FIFO-очереди
poetry run pytest tests/tasks

# Интеграционные тесты (требуются запущенные PostgreSQL, Redis и MinIO)
poetry run pytest tests/integration -m integration
```

### Frontend (TypeScript + Vite)

```bash
cd frontend
npm install
npm run typecheck
npm run build
```

## Реализованные доп. возможности

- **Presigned Multipart Upload напрямую в MinIO (`B-01`):**
  - `POST /api/v1/cameras/{camera_id}/videos/multipart/init` (`201`) — создаёт S3 multipart-сессию в MinIO + Redis (TTL 24 ч) и возвращает presigned `PUT` URL для частей по 10 МБ;
  - `POST /api/v1/cameras/{camera_id}/videos/multipart/complete` (`202`) — завершает сборку объекта в MinIO, проверяет размер, обновляет Redis GeoJSON и ставит видео в Celery FIFO-очередь (проверка сигнатуры `ftyp` выполняется воркером);
  - `POST /api/v1/cameras/{camera_id}/videos/multipart/abort` (`204`) — идемпотентно отменяет загрузку в MinIO и удаляет сессию в Redis;
  - фронтенд (`ImportVideoModal`) загружает части напрямую в MinIO (concurrency = 3, общий прогресс, `ETag` через CORS `MINIO_API_CORS_ALLOW_ORIGIN`, отмена через `/abort`).

## Бэклог / возможные расширения

- **AI-пайплайн (`A1–A6`):**
  - **A1 — Vision:** реальная детекция и трекинг объектов вместо симуляции трассировки.
  - **A2 — LangGraph:** оркестрация многошаговых сценариев анализа видео и формирования отчётов.
  - **A3 — pgvector:** семантический поиск по сценам, кадрам и описаниям событий.
  - **A4 — LangChain assistant:** диалоговый ассистент для запросов к камерам, видео и результатам анализов на естественном языке.
  - **A5 — Langfuse:** трассировка, наблюдаемость и оценка качества LLM/AI-пайплайна.
  - **A6 — Rate & budget limits:** квоты, лимиты запросов и контроль бюджета токенов/вычислений на пользователя и организацию.
