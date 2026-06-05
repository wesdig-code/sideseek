import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Expose sur 0.0.0.0 : le serveur reste joignable depuis un navigateur
    // Windows même si le forwarding localhost de WSL2 ne s'active pas.
    host: true,
  },
});
