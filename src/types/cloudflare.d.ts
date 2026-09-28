declare module 'cloudflare:node' {
  export interface HttpServerHandlerOptions {
    port?: number;
  }
  export function httpServerHandler(options?: HttpServerHandlerOptions | { port: number } | number | any): any;
}
