import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createApp, resetDatabase, signUp } from './support/app';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const credentials = { email: 'ana@loja.com', password: 'password-123' };

  // A fresh app per test also gives each one empty rate limit counters.
  beforeEach(async () => {
    app = await createApp();
    await resetDatabase(app);
  });
  afterEach(() => app.close());

  it('registers, normalizing the email and returning no password data', async () => {
    const response = await http()
      .post('/auth/register')
      .send({ ...credentials, email: '  Ana@Loja.com ' })
      .expect(201);

    expect(Object.keys(response.body as object).sort()).toEqual([
      'createdAt',
      'email',
      'id',
    ]);
    expect(response.body).toMatchObject({ email: 'ana@loja.com' });
    const row = await app.get(PrismaService).user.findFirstOrThrow();
    expect(row.passwordHash).toMatch(/^\$2b\$12\$/);
  });

  it.each([
    [{ email: 'ana@', password: 'password-123' }],
    [{ email: 'ana@loja.com', password: '1234567' }],
    [{ email: 'ana@loja.com', password: 'a'.repeat(73) }],
    [{ email: 'ana@loja.com' }],
  ])('answers 400 to %j', async (body) => {
    await http().post('/auth/register').send(body).expect(400);
  });

  it('gives one 201 and one 409 to two simultaneous registrations', async () => {
    const responses = await Promise.all([
      http().post('/auth/register').send(credentials),
      http().post('/auth/register').send(credentials),
    ]);

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(responses.find((r) => r.status === 409)?.body).toMatchObject({
      statusCode: 409,
      code: 'email_already_registered',
    });
  });

  it('logs in with a JWT that lasts 24h', async () => {
    await http().post('/auth/register').send(credentials).expect(201);
    const response = await http()
      .post('/auth/login')
      .send(credentials)
      .expect(200);

    const { accessToken, expiresIn } = response.body as {
      accessToken: string;
      expiresIn: number;
    };
    const claims = app
      .get(JwtService, { strict: false })
      .decode<{ iat: number; exp: number }>(accessToken);
    expect(expiresIn).toBe(86400);
    expect(claims.exp - claims.iat).toBe(86400);
  });

  it('answers the same 401 to an unknown email and a wrong password', async () => {
    await http().post('/auth/register').send(credentials).expect(201);
    const unknown = await http()
      .post('/auth/login')
      .send({ ...credentials, email: 'x@loja.com' })
      .expect(401);
    const wrong = await http()
      .post('/auth/login')
      .send({ ...credentials, password: 'wrong-password' })
      .expect(401);

    expect(unknown.body).toEqual(wrong.body);
    expect(wrong.body).toMatchObject({ code: 'invalid_credentials' });
  });

  it.each(['/auth/login', '/auth/register'])(
    'answers 429 to the 11th call to %s in a minute, ignoring X-Forwarded-For',
    async (path) => {
      for (let i = 0; i < 10; i++) {
        const response = await http()
          .post(path)
          .set('X-Forwarded-For', `10.0.0.${i}`)
          .send({});
        expect(response.status).toBe(400);
      }
      await http()
        .post(path)
        .set('X-Forwarded-For', '10.0.1.1')
        .send({})
        .expect(429);
    },
  );

  it('counts clients separately behind a trusted proxy', async () => {
    await app.close();
    process.env.TRUST_PROXY = '1';
    app = await createApp();
    process.env.TRUST_PROXY = '';
    const call = (ip: string) =>
      http().post('/auth/login').set('X-Forwarded-For', ip).send({});

    for (let i = 0; i < 10; i++) await call('10.0.0.1').expect(400);
    await call('10.0.0.1').expect(429);
    await call('10.0.0.2').expect(400);
  });

  it('refuses a password that only matches in its first 72 bytes', async () => {
    const password = 'a'.repeat(72);
    const email = credentials.email;
    await http().post('/auth/register').send({ email, password }).expect(201);

    await http().post('/auth/login').send({ email, password }).expect(200);
    const response = await http()
      .post('/auth/login')
      .send({ email, password: `${password}WRONG-SUFFIX` })
      .expect(401);
    expect(response.body).toMatchObject({ code: 'invalid_credentials' });
  });

  it('logs out with 204 only when authenticated', async () => {
    const { bearer } = await signUp(app, credentials.email);

    await http().post('/auth/logout').expect(401);
    await http().post('/auth/logout').set('Authorization', bearer).expect(204);
  });

  it('refuses forged, expired, state-signed and orphaned tokens', async () => {
    const { userId, bearer } = await signUp(app, credentials.email);
    const jwt = new JwtService();
    const sign = (secret: string, iat = Math.floor(Date.now() / 1000)) =>
      jwt.sign({ sub: userId, iat }, { secret, expiresIn: 86400 });
    const logout = (token: string) =>
      http().post('/auth/logout').set('Authorization', `Bearer ${token}`);
    const secret = process.env.JWT_SECRET!;

    await logout(sign(secret)).expect(204);
    await logout(sign('another-secret-with-at-least-32-chars')).expect(401);
    await logout(sign(process.env.SHOPEE_STATE_SECRET!)).expect(401);
    await logout(sign(secret, Math.floor(Date.now() / 1000) - 86401)).expect(
      401,
    );

    await app.get(PrismaService).user.delete({ where: { id: userId } });
    await http().post('/auth/logout').set('Authorization', bearer).expect(401);
  });

  it('no longer serves the template route', async () => {
    await http().get('/').expect(404);
  });
});
