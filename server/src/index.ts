import { Hono } from 'hono';
import { logger } from 'hono/logger'
import { cors } from 'hono/cors';
import { routes } from './routes';

const app = new Hono();

app.use(logger())
app.use(
  '*',
  cors({
    origin: (origin) => origin ?? '*',
    allowHeaders: ['Authorization', 'Content-Type'],
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    credentials: true,
  })
);

app.get('/', (c) => c.text('Hello Hono!'));

app.route('/', routes);

export default {
  port: Number(process.env.PORT ?? 3004),
  fetch: app.fetch,
};