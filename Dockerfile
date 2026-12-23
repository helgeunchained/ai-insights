FROM python:3.12-slim
WORKDIR /site
RUN pip install --no-cache-dir 'fastapi>=0.115,<1' 'uvicorn>=0.34,<1'
COPY assets/ ./assets/
COPY example.json chat.py public.py ./
USER 1000
CMD ["uvicorn","public:app","--host","0.0.0.0","--port","8080"]
