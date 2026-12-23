# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

## Backend

The Express API is separate from the Vite frontend. Add your Neon connection string to the root `.env` file:

```env
DATABASE_URL=your_neon_connection_string
```

Run the API in development with `npm run server:dev` (default port `3000`), then check `http://localhost:3000/api/health`. A successful response confirms the backend and PostgreSQL connection. If `DATABASE_URL` is missing or PostgreSQL is unreachable, the endpoint responds with HTTP `503`.

Use `npm run server:build` to compile the backend and `npm run server:start` to run the compiled server. The Vite development server proxies `/api` to the backend on port `3000`.

Authentication uses `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/me`. Sessions use HttpOnly cookies; password hashes and session-token hashes are stored server-side. The backend health check performs `SELECT 1`.

The Drizzle schema is in `server/src/schema.ts`. `npm run db:generate` creates a SQL migration under `server/drizzle/`; it does not apply the migration. Review and approve the generated schema before running any migration against Neon.

Player survival time is accumulated by authenticated game heartbeats, not by account login or Player reads. The backend tracks per-tab game presence with a 30-second heartbeat lease and stores Hunger/Health progress remainders in PostgreSQL. Review and apply the generated migration manually before deploying this backend version; builds and Render deploys do not apply migrations.

## Deploying to Render

Deploy this project as one Node.js Web Service from the repository root. Express serves the Vite `dist/` output and the `/api/*` routes from the same origin, so production uses the frontend's relative `/api` requests without CORS configuration.

- Build Command: `npm ci --include=dev && npm run build:render`
- Start Command: `npm run server:start`
- Health Check Path: `/api/health`
- Environment Variables: `NODE_ENV=production`, `DATABASE_URL` (set as a secret using the Neon pooled connection string), and optionally `NODE_VERSION=24.19.0`. Render provides `PORT` automatically.

The Render build runs `npm run build` for the frontend and `npm run server:build` for Express. The Web Service does not use a Publish Directory. The frontend build output is `dist/`, served by Express. Do not run database migrations as part of the deploy command.

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
