import { defineConfig } from "vite"
import { chromium } from "./server/chromium.ts"
import { designs } from "./server/designs.ts"

const designsDir = process.env.DESIGNS_DIR ?? "designs"

export default defineConfig({
  plugins: [designs(designsDir), chromium(designsDir)],
  server: { port: Number(process.env.PORT ?? 5190), strictPort: true }
})
