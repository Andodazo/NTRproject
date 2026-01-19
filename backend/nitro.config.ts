import { defineNitroConfig } from 'nitropack/config'

export default defineNitroConfig({
  srcDir: "server",
  // scanDir ではなく scanDirs が正解です
  scanDirs: [
    "utils",
    "repositories",
    "services"
  ],
  preset: "node-server",
  runtimeConfig: {
    geminiApiKey: process.env.GEMINI_API_KEY,
    fakeNewsEnabled: process.env.FAKE_NEWS_ENABLED === "true",
    databaseUrl: process.env.DATABASE_URL
  }
})