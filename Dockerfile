# ---------------------------------------------------------------- interface --
# Node builds the React app; the runtime image never needs Node at all.
FROM node:22-slim AS ui
WORKDIR /app

# Vite and its React plugin are devDependencies, so `npm ci` cannot skip them -
# but Playwright is in there too and its postinstall would pull ~150 MB of
# browsers into a build that will never run a test.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY frontend/package.json frontend/package-lock.json frontend/
RUN cd frontend && npm ci

COPY frontend/ frontend/
RUN cd frontend && npm run build          # -> /app/backend/static

# ------------------------------------------------------------------ runtime --
FROM python:3.13-slim AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    APP_ENV=production \
    PORT=10000

WORKDIR /app

COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ backend/
COPY --from=ui /app/backend/static backend/static

RUN useradd --create-home --uid 10001 kachuful && chown -R kachuful /app
USER kachuful

EXPOSE 10000

# --workers 1 is not a performance choice, it is a correctness one: every room,
# hand and bot lives in this process's memory, so two workers would deal two
# different games to players who think they are at the same table.  Concurrency
# comes from threads, which share that memory.
#
# gthread rather than gevent or eventlet: simple-websocket reads the raw socket
# out of `gunicorn.socket`, so real WebSockets work without monkey-patching -
# and eventlet does not support Python 3.13.
# --chdir, not `backend.app:app`: app.py imports `game.cards` and friends as
# top-level modules, so backend/ has to be the working directory.
CMD gunicorn --chdir backend app:app \
    --worker-class gthread \
    --workers 1 \
    --threads 24 \
    --bind "0.0.0.0:${PORT}" \
    --timeout 120 \
    --graceful-timeout 30 \
    --keep-alive 15 \
    --access-logfile - \
    --error-logfile - \
    --log-level info
