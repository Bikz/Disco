/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CONVEX_URL?: string;
  readonly VITE_DISCO_AUTH_MODE?: string;
  readonly VITE_DISCO_AUTH_SIGN_IN_URL?: string;
  readonly VITE_DISCO_AUTH_SIGN_OUT_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
