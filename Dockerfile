# Base image with Bun installed
FROM oven/bun:latest

# Set working directory
WORKDIR /app

# Copy only package files for dependency installation
COPY bun.lockb package.json tsconfig.json tsconfig.build.json ./

# Install dependencies
RUN bun install --production

# Copy the entire source code
COPY . .

# Build the application
RUN bun run build

# Expose the application port
EXPOSE 3000

# Set the start command
CMD ["bun", "run", "start:prod"]
