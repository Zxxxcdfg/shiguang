FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt ./
# Only image, nutrition and dialogue endpoints are exposed by backend.workflow:app.
RUN grep -Ev '^(vosk|imageio-ffmpeg)==' requirements.txt > api-requirements.txt \
 && python -m pip install --no-cache-dir --only-binary=:all: -r api-requirements.txt
COPY backend/__init__.py backend/access.py backend/workflow.py backend/conversation.py backend/ai.py backend/cloud.py backend/kitchen.py backend/media.py ./backend/
COPY frontend/foods.js ./frontend/
ENV SHIGUANG_CHAT_MODEL=off PYTHONDONTWRITEBYTECODE=1
USER 10001:10001
EXPOSE 8080
CMD ["python","-m","uvicorn","backend.workflow:app","--host","0.0.0.0","--port","8080","--workers","1","--no-access-log","--limit-concurrency","12"]
