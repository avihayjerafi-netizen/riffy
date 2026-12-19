FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/* && python3 -m venv /opt/yt && /opt/yt/bin/pip install --no-cache-dir --upgrade 'yt-dlp[default]==2026.12.12' 
ENV PATH="/opt/yt/bin:$PATH"
WORKDIR /app
COPY package.json server.js ./
COPY public ./public
USER node
CMD ["node","server.js"]
