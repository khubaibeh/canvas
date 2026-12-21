import { defineConfig } from "vite"
import { canvas } from "./server/vite.ts"

export default defineConfig({
  plugins: [canvas(process.env.DESIGNS_DIR ?? "designs")],
  server: { port: Number(process.env.PORT ?? 5190), strictPort: true },
  build: { outDir: "dist/app" }
})
