import { defineConfig } from "vite"
import { frameboard } from "./server/vite.ts"

export default defineConfig({
  plugins: [frameboard(process.env.DESIGNS_DIR ?? "designs")],
  server: { port: Number(process.env.PORT ?? 5190), strictPort: true },
  build: { outDir: "dist/app" }
})
