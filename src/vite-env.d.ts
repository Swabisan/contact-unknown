/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The ghost server's address (slice 14, src/client/ghosts.ts). A release build without one makes no network call. */
  readonly VITE_GHOSTS_URL?: string;
  /** 'off' turns live PvP off while ghosts stay on (src/client/pvp.ts): the shots tool sets it, so its pictures never wait on a queue. */
  readonly VITE_PVP?: string;
}
