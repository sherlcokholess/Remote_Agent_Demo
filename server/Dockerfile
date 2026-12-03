FROM python:3.14-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

ENV GATEWAY_HOST=0.0.0.0 \
    GATEWAY_PORT=8765 \
    OPENCODE_URL=http://127.0.0.1:4096 \
    DATA_DIR=/app/data \
    STATIC_DIR=/app/static

EXPOSE 8765

CMD ["python", "-m", "app.main"]
