import { joinAddress, loadConfig } from './app-config';

describe('loadConfig', () => {
    it('applies defaults when nothing is set', () => {
        const config = loadConfig({});
        expect(config.port).toBe(3000);
        expect(config.bindAddress).toBe('0.0.0.0');
        expect(config.spotifyClientId).toBe('');
        expect(config.publicUrl).toBeNull();
        expect(config.demoMode).toBe(false);
    });

    it('reads BIND_ADDRESS', () => {
        expect(loadConfig({ BIND_ADDRESS: '127.0.0.1' }).bindAddress).toBe('127.0.0.1');
    });

    it('trims surrounding whitespace from BIND_ADDRESS', () => {
        expect(loadConfig({ BIND_ADDRESS: '  127.0.0.1  ' }).bindAddress).toBe('127.0.0.1');
    });

    it('reads PORT and PUBLIC_URL, trimming a trailing slash', () => {
        const config = loadConfig({ PORT: '8080', PUBLIC_URL: 'https://arcade.example.com/' });
        expect(config.port).toBe(8080);
        expect(config.publicUrl).toBe('https://arcade.example.com');
    });

    it('reads and trims SPOTIFY_CLIENT_ID', () => {
        expect(loadConfig({ SPOTIFY_CLIENT_ID: '  abc  ' }).spotifyClientId).toBe('abc');
    });

    it('reads DEMO_MODE', () => {
        expect(loadConfig({ DEMO_MODE: 'true' }).demoMode).toBe(true);
    });

    it('listens on PORT when SERVER_PORT is unset', () => {
        expect(loadConfig({ PORT: '8080' }).serverPort).toBe(8080);
    });

    it('defaults serverPort to 3000 when neither SERVER_PORT nor PORT is set', () => {
        expect(loadConfig({}).serverPort).toBe(3000);
    });

    it('reads SERVER_PORT', () => {
        expect(loadConfig({ SERVER_PORT: '3001' }).serverPort).toBe(3001);
    });

    it('treats an empty SERVER_PORT as unset', () => {
        expect(loadConfig({ SERVER_PORT: '', PORT: '8080' }).serverPort).toBe(8080);
    });

    it('treats a non-numeric SERVER_PORT as unset', () => {
        expect(loadConfig({ SERVER_PORT: 'abc', PORT: '8080' }).serverPort).toBe(8080);
    });

    it('prefers SERVER_PORT over PORT for serverPort and keeps PORT as the public port', () => {
        const config = loadConfig({ SERVER_PORT: '3001', PORT: '3000' });
        expect(config.serverPort).toBe(3001);
        expect(config.port).toBe(3000);
    });

    it('listens on PORT in dev even when SERVER_PORT is set', () => {
        const config = loadConfig({ WEB_DEV_SERVER: 'true', SERVER_PORT: '4001', PORT: '3000' });

        expect(config.serverPort).toBe(3000);
        expect(config.port).toBe(3000);
    });

    it('defaults webDevServer to false', () => {
        expect(loadConfig({}).webDevServer).toBe(false);
    });

    it('enables webDevServer when WEB_DEV_SERVER=true', () => {
        expect(loadConfig({ WEB_DEV_SERVER: 'true' }).webDevServer).toBe(true);
    });

    it('keeps webDevServer off for any other WEB_DEV_SERVER value', () => {
        expect(loadConfig({ WEB_DEV_SERVER: '1' }).webDevServer).toBe(false);
    });
});

describe('joinAddress', () => {
    it('uses PUBLIC_URL when set', () => {
        expect(joinAddress({ publicUrl: 'https://arcade.example.com', port: 3000 }, '192.168.1.20')).toBe(
            'https://arcade.example.com',
        );
    });

    it('derives http://<detected address>:<port> when PUBLIC_URL is unset', () => {
        expect(joinAddress({ publicUrl: null, port: 3000 }, '192.168.1.20')).toBe('http://192.168.1.20:3000');
    });

    it('falls back to loopback when no network address is detected', () => {
        expect(joinAddress({ publicUrl: null, port: 8080 }, null)).toBe('http://127.0.0.1:8080');
    });

    it('builds from PORT, not SERVER_PORT, when both are set', () => {
        const config = loadConfig({ PORT: '3000', SERVER_PORT: '3001' });
        expect(joinAddress(config, '192.168.1.20')).toBe('http://192.168.1.20:3000');
    });
});
