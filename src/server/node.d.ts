/**
 * The few Node APIs the ghost server's shell (server.ts) uses, typed here: the project carries no
 * Node types, and the server adds no dependency. Only server.ts imports these modules.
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
  export interface Server {
    listen(port: number, listening?: () => void): void;
    on(event: 'error', listener: (err: Error) => void): void;
    close(closed?: () => void): void;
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
