FROM node:24-alpine
WORKDIR /app

# copy manifests first so dependency installs are cached between code changes
COPY package*.json ./
RUN npm ci --omit=dev

COPY server.js ./
COPY src ./src

ENV NODE_ENV=production
EXPOSE 3000
USER node
CMD ["node", "server.js"]