import { INestApplication } from '@nestjs/common';
import { AddressInfo } from 'node:net';
import { loadConfig } from './config/app-config';
import { createApp } from './main';

describe('createApp in production', () => {
    let app: INestApplication;
    let url: string;

    beforeAll(async () => {
        app = await createApp(loadConfig({}), false);
        await app.listen(0, '127.0.0.1');
        const { port } = app.getHttpServer().address() as AddressInfo;
        url = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
        await app.close();
    });

    it('answers the API', async () => {
        const res = await fetch(`${url}/api/config`);
        expect(res.status).toBe(200);
    });

    it('does not serve the web app at /', async () => {
        const res = await fetch(`${url}/`);
        expect(res.status).toBe(404);
    });

    it('does not serve the web app at a client-side route', async () => {
        const res = await fetch(`${url}/join/ABCD`);
        expect(res.status).toBe(404);
    });
});
