import { JwtService } from '@nestjs/jwt';
import { JwtConnectionState } from './jwt.connection-state';

describe('JwtConnectionState', () => {
  const jwt = new JwtService();
  const state = new JwtConnectionState(jwt, 'state-secret-'.repeat(3));

  afterEach(() => jest.useRealTimers());

  it('belongs only to the user it was issued to', async () => {
    const issued = await state.issue('ana');

    await expect(state.belongsTo(issued, 'ana')).resolves.toBe(true);
    await expect(state.belongsTo(issued, 'bia')).resolves.toBe(false);
  });

  it('expires after 10 minutes', async () => {
    jest.useFakeTimers({
      now: new Date('2026-12-03T12:00:00Z'),
      doNotFake: ['nextTick', 'setImmediate'],
    });
    const issued = await state.issue('ana');

    jest.setSystemTime(new Date('2026-12-03T12:09:59Z'));
    await expect(state.belongsTo(issued, 'ana')).resolves.toBe(true);
    jest.setSystemTime(new Date('2026-12-03T12:10:01Z'));
    await expect(state.belongsTo(issued, 'ana')).resolves.toBe(false);
  });

  it('refuses a token signed with the session secret', async () => {
    const session = await jwt.signAsync(
      { sub: 'ana' },
      { secret: 'session-secret-'.repeat(3) },
    );

    await expect(state.belongsTo(session, 'ana')).resolves.toBe(false);
  });
});
