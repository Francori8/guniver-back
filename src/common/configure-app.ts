import { NestExpressApplication } from '@nestjs/platform-express';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { createValidationPipe } from './pipes/validation.pipe';

// El preview de correlativas recibe el HTML entero de la página del SIU como
// JSON. El resto de los bodies son chicos (los PDF/Excel van por multer).
const LARGE_BODY_ROUTES = ['/requirement-import/preview'];
const LARGE_BODY_LIMIT = '10mb';
const DEFAULT_BODY_LIMIT = '2mb';

/**
 * Middlewares, pipes y límites compartidos por main.ts y los tests e2e, para
 * que los tests corran contra la misma configuración que producción.
 */
export function configureApp(app: NestExpressApplication): void {
  // Railway pone un proxy delante: sin esto req.ip es la IP del proxy y el
  // rate limit queda compartido entre todos los usuarios. TRUST_PROXY_HOPS
  // permite ajustarlo si cambia la cantidad de proxies.
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));

  app.use(helmet());

  // El primer parser que matchea marca el body como leído y los siguientes lo
  // saltean, así que las rutas grandes van antes que el límite general.
  for (const route of LARGE_BODY_ROUTES) {
    app.use(route, json({ limit: LARGE_BODY_LIMIT }));
  }
  app.use(json({ limit: DEFAULT_BODY_LIMIT }));
  app.use(urlencoded({ extended: true, limit: DEFAULT_BODY_LIMIT }));

  app.useGlobalPipes(createValidationPipe());
}
