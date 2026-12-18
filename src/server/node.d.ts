/**
 * The few Node APIs the server's shell uses (server.ts, and pvpSocket.ts for live PvP), typed here,
 * and the part of the `ws` package pvpSocket.ts uses: the project carries no Node types, and ws
 * ships none. Only the shell and the tests that start it import these modules.
 */
declare module 'node:http' {
  export interface IncomingMessage {
    method?: string;
    url?: string;
    headers: Record<string, string | string[] | undefined>;
    setEncoding(encoding: 'utf8'): void;
    on(event: 'data', listener: (chunk: string) => void): void;
    on(event: 'end', listener: () => void): void;
    on(event: 'error', listener: (err: Error) => void): void;
  }
  export interface ServerResponse {
    writeHead(status: number, headers: Record<string, string>): void;
    end(body?: string): void;
    destroy(): void;
  }
  /** The connection under an upgrade request, before it is a WebSocket. */
  export interface Socket {
    end(data?: string): void;
  }
  export interface Server {
    listen(port: number, listening?: () => void): void;
    on(event: 'error', listener: (err: Error) => void): void;
    on(event: 'upgrade', listener: (req: IncomingMessage, socket: Socket, head: unknown) => void): void;
    address(): { port: number } | string | null;
    close(closed?: () => void): void;
    closeAllConnections(): void;
  }
  export function createServer(handler: (req: IncomingMessage, res: ServerResponse) => void): Server;
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function writeFileSync(path: string, data: string): void;
  export function renameSync(from: string, to: string): void;
}

declare module 'node:process' {
  const process: { env: Record<string, string | undefined>; exit(code?: number): never };
  export default process;
}

declare module 'ws' {
  import type { IncomingMessage, Socket } from 'node:http';
  export interface RawData {
    toString(): string;
  }
  export class WebSocket {
    readonly OPEN: number;
    readonly readyState: number;
    send(data: string): void;
    close(code?: number): void;
    terminate(): void;
    ping(): void;
    on(event: 'message', listener: (data: RawData, isBinary: boolean) => void): this;
    on(event: 'pong' | 'close', listener: () => void): this;
    on(event: 'error', listener: (err: Error) => void): this;
  }
  export class WebSocketServer {
    constructor(options: { noServer: true; maxPayload?: number });
    handleUpgrade(req: IncomingMessage, socket: Socket, head: unknown, done: (ws: WebSocket) => void): void;
  }
}
