# chromium + playwright (même version que dans package.json)
FROM mcr.microsoft.com/playwright:v1.65.1-noble
WORKDIR /tests
COPY package.json package-lock.json ./
RUN npm ci
COPY playwright.config.js poc.spec.js ./
ENTRYPOINT ["npx", "playwright", "test"]
