FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV PORT=2567
EXPOSE 2567

CMD ["node", "index.js"]