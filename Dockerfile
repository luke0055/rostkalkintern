FROM node:22-alpine
WORKDIR /app
COPY server.js VERSION ./
COPY public ./public
ENV NODE_ENV=production DATA_DIR=/data PORT=8200
VOLUME /data
EXPOSE 8200
CMD ["node", "server.js"]
