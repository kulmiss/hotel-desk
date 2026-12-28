FROM node:22-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && chown -R node:node .next
ENV NODE_ENV=production
USER node
EXPOSE 3000
# every start brings the database up to date, and creates the superadmin the first time
CMD ["sh", "-c", "npm run db:migrate && npm run create-superadmin -- --only-new && exec node_modules/.bin/next start"]
