import { defineConfig } from "vite"

export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist/sdk",
    emptyOutDir: false,
    target: "es2022",
    lib: { entry: "src/sdk/index.ts", formats: ["es"], fileName: () => "opencode-sidebar.js" },
  },
})
