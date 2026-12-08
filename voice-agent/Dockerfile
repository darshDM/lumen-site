FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# Install dependencies first (cached layer)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# App source
COPY server.js agent.js scoring.js ./
COPY config ./config
COPY public ./public
RUN mkdir -p /app/data

EXPOSE 3000
CMD ["node", "server.js"]
