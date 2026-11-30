import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The OAuth redirect lands on :3434, so never drift to another port.
  server: { port: 3434, strictPort: true },
  preview: { port: 3434, strictPort: true },
});
