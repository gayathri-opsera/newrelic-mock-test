# Dockerfile for Mock New Relic API Server
# Opsera Code-to-Cloud Enterprise v0.901

FROM node:20-alpine

# Create non-root user for security (RULE 74)
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 -G nodejs

WORKDIR /app

# Copy package files first for better layer caching
COPY package*.json ./

# Install dependencies (RULE 73: Use npm install instead of npm ci)
RUN npm install --omit=dev --legacy-peer-deps && \
    npm cache clean --force

# Copy application source
COPY src/ ./src/

# Set ownership to non-root user
RUN chown -R nodejs:nodejs /app

# Switch to non-root user
USER nodejs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# Start application
CMD ["node", "src/index.js"]
