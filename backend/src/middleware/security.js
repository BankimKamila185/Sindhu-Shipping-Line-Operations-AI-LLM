import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';

export function applySecurityMiddleware(app) {
  const allowedOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", allowedOrigin, 'http://127.0.0.1:5173', 'ws://127.0.0.1:5001', 'ws://localhost:5001'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      xFrameOptions: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  // Allow-list strict CORS origins (localhost & 127.0.0.1 Vite dev/preview ports)
  const validOrigins = new Set([
    allowedOrigin,
    'http://127.0.0.1:5173',
    'http://localhost:5173',
    'http://127.0.0.1:4173',
    'http://localhost:4173',
  ]);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || validOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS policy'));
      },
      methods: ['GET', 'POST'],
      credentials: false,
    })
  );

  // Disable unused HTTP methods beyond GET/POST/OPTIONS
  app.use((req, res, next) => {
    if (!['GET', 'POST', 'OPTIONS'].includes(req.method)) {
      return res.status(405).json({ error: 'Method not allowed' });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    return next();
  });

  // Rate limit API endpoints
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again shortly.' },
  });

  app.use('/api', apiLimiter);

  // TODO(security): Authentication/RBAC user login is omitted because this is a local single-operator
  // college project dashboard running on 127.0.0.1. Add OAuth2/JWT + CSRF before multi-user deployment.
}
