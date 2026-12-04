import { Pacer } from './pacer';

describe('Pacer', () => {
  it('spaces calls that start together, whoever makes them', async () => {
    const pauses: number[] = [];
    const pacer = new Pacer(
      120,
      (ms) => {
        pauses.push(ms);
        return Promise.resolve();
      },
      () => 1_000,
    );
    await Promise.all([pacer.wait(), pacer.wait(), pacer.wait()]);
    expect(pauses).toEqual([121, 241]);
  });

  it('does not wait when the interval has already passed', async () => {
    let now = 1_000;
    const pauses: number[] = [];
    const pacer = new Pacer(
      120,
      (ms) => Promise.resolve(void pauses.push(ms)),
      () => now,
    );
    await pacer.wait();
    now += 120;
    await pacer.wait();
    expect(pauses).toEqual([]);
  });
});
