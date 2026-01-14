export default defineNitroConfig({
  srcDir: "server",
  preset: "node-server",
  runtimeConfig: {
    // private server-side only
    geminiApiKey: process.env.GEMINI_API_KEY,
    fakeNewsEnabled: process.env.FAKE_NEWS_ENABLED === "true",
    databaseUrl: process.env.DATABASE_URL
  }
})
