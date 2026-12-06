FROM node:24-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    tesseract-ocr-chi-sim \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json ./
COPY server/package*.json ./server/
COPY client/package*.json ./client/

RUN npm --prefix server install --omit=dev && npm --prefix client install

COPY server ./server
COPY client ./client

RUN npm --prefix client run build && rm -rf client/node_modules

ENV NODE_ENV=production
ENV PORT=7860

EXPOSE 7860

CMD ["node", "server/src/index.js"]
