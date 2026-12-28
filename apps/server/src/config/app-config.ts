import { networkInterfaces } from 'node:os';

export interface AppConfig {
    /** The public port people open (PORT): the server's own in dev, Caddy's in Compose. Default 3000. */
    port: number;
    /**
     * The port the server listens on (SERVER_PORT). Unset means `port`. In dev it is always `port`,
     * because the server then serves the web app itself.
     */
    serverPort: number;
    /** Network interface the server listens on. Default 0.0.0.0 (all interfaces). */
    bindAddress: string;
    spotifyClientId: string;
    /** The address other devices use to reach this server (PUBLIC_URL). Null when not set. */
    publicUrl: string | null;
    demoMode: boolean;
    /** Development only: run Vite as middleware for the web app (hot reload). */
    webDevServer: boolean;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
    const port = Number(env['PORT']) || 3000;
    const webDevServer = env['WEB_DEV_SERVER'] === 'true';

    return {
        port,
        serverPort: webDevServer ? port : Number(env['SERVER_PORT']) || port,
        bindAddress: env['BIND_ADDRESS']?.trim() || '0.0.0.0',
        spotifyClientId: env['SPOTIFY_CLIENT_ID']?.trim() ?? '',
        publicUrl: env['PUBLIC_URL']?.trim().replace(/\/+$/, '') || null,
        demoMode: env['DEMO_MODE'] === 'true',
        webDevServer,
    };
}

/**
 * The address other devices use to reach this server. When PUBLIC_URL is set it
 * is used as-is; otherwise it is derived from the detected network address and port.
 */
export function joinAddress(
    config: Pick<AppConfig, 'publicUrl' | 'port'>,
    lanAddress: string | null = findLanAddress(),
): string {
    if (config.publicUrl) return config.publicUrl;
    return `http://${lanAddress ?? '127.0.0.1'}:${config.port}`;
}

/** First non-internal IPv4 address, so phones on the same network can reach this machine. */
export function findLanAddress(): string | null {
    for (const addresses of Object.values(networkInterfaces())) {
        for (const address of addresses ?? []) {
            if (address.family === 'IPv4' && !address.internal) return address.address;
        }
    }
    return null;
}
