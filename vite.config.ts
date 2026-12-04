/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// The page may load its own files and talk to ElevenLabs, and nothing else. The policy is written into
// production builds as a <meta> tag, so it holds on any static host.
const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "connect-src 'self' https://api.elevenlabs.io",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'drift-off:content-security-policy',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<!-- content-security-policy -->', `<meta http-equiv="Content-Security-Policy" content="${POLICY}" />`)
  };
}

export default defineConfig({
  // Relative paths, so the build works at a domain root and in a sub-folder alike.
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  build: { target: 'es2022' },
  server: { port: 5190 },
  preview: { port: 5191 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] }
});
