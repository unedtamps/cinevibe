import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The OAuth redirect lands on :3000, so never drift to another port.
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
});
