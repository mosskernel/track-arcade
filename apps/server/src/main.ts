import 'reflect-metadata';
import 'dotenv/config';
import { Logger, LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AppConfig, joinAddress, loadConfig } from './config/app-config';

const LOG_LEVELS: LogLevel[] =
    process.env['LOG_LEVEL'] === 'debug' ? ['log', 'error', 'warn', 'debug', 'verbose'] : ['log', 'error', 'warn'];

export async function createApp(config: AppConfig, logging = true): Promise<NestExpressApplication> {
    const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
        logger: logging ? LOG_LEVELS : false,
    });
    if (config.webDevServer) {
        // Dev-only path, imported dynamically so Vite stays out of the production bundle.
        const { attachViteDevServer } = await import('./dev/vite-dev-middleware');
        await attachViteDevServer(app);
    }
    return app;
}

async function bootstrap(): Promise<void> {
    const config = loadConfig();
    const app = await createApp(config);
    await app.listen(config.serverPort, config.bindAddress);

    const logger = new Logger('Bootstrap');
    logger.log(`Host screen: http://127.0.0.1:${config.port}`);
    logger.log(`Players join at: ${joinAddress(config)}`);
    if (!config.spotifyClientId && !config.demoMode) {
        logger.warn('SPOTIFY_CLIENT_ID is not set: hosts cannot log in with Spotify.');
    }
    if (config.demoMode) logger.warn('DEMO_MODE is on: the built-in demo playlist is available.');
}

if (require.main === module) {
    void bootstrap();
}
