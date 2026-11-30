import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { stripCoaching } from './scripts/strip-coaching';

// Everything is inline in the built file, so it may not load from or send to the network. Build only:
// the dev server needs its external module script and its HMR socket.
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
const contentSecurityPolicy = () => ({
  name: 'content-security-policy',
  apply: 'build' as const,
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' as const }],
});

// `--mode customer` builds the copy for customers: each module's talk track and what to click next are
// left out of the file (see scripts/strip-coaching.ts), and the presenter panel becomes plain Notes.
const customerContent = () => ({
  name: 'strip-coaching',
  apply: 'build' as const,
  transform: (code: string, id: string) => (/[\\/]modules[\\/][^\\/]+[\\/]content\.ts$/.test(id) ? stripCoaching(code) : undefined),
});

// One self-contained HTML file: JS, CSS and fonts are inlined so it works offline and as an attachment.
export default defineConfig(({ mode }) => {
  const customer = mode === 'customer';
  return {
    plugins: [preact(), contentSecurityPolicy(), ...(customer ? [customerContent()] : []), viteSingleFile()],
    define: { __CUSTOMER__: JSON.stringify(customer) },
    build: { target: 'es2020', assetsInlineLimit: 100000000, cssCodeSplit: false, reportCompressedSize: false, outDir: customer ? 'dist-customer' : 'dist' },
  };
});
