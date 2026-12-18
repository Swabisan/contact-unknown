/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The ghost server's address (slice 14, src/client/ghosts.ts). A release build without one makes no network call. */
  readonly VITE_GHOSTS_URL?: string;
}
