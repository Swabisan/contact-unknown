/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The ghost server's address. A release build without one makes no network call. */
  readonly VITE_GHOSTS_URL?: string;
  /** 'off' turns live PvP off while ghosts stay on, so the screenshot tool never waits on a queue. */
  readonly VITE_PVP?: string;
}
