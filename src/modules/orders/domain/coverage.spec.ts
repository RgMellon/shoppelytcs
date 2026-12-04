import { coverageOf, isComplete, jobWindow, ordersToRetry } from './coverage';
import type { SyncLog, SyncTrigger } from './sync-log';

const at = (day: string) => new Date(`2026-${day}T12:00:00Z`);

function log(
  trigger: SyncTrigger,
  from: string,
  to: string,
  rest: Partial<SyncLog> = {},
): SyncLog {
  return {
    id: from,
    trigger,
    syncedFrom: at(from),
    syncedTo: at(to),
    listingComplete: true,
    ordersFound: 0,
    ordersSaved: 0,
    status: 'success',
    errors: [],
    startedAt: at(to),
    finishedAt: at(to),
    ...rest,
  };
}

const failed = (orderSn: string) => ({
  orderSn,
  from: null,
  to: null,
  code: 'invalid_order',
});

describe('coverageOf', () => {
  const covered = (logs: SyncLog[]) => {
    const coverage = coverageOf(logs);
    return coverage && [coverage.from, coverage.to];
  };

  it('is empty without a complete listing', () => {
    expect(
      covered([log('manual', '09-01', '11-01', { listingComplete: false })]),
    ).toBeNull();
  });

  it('grows with the scheduled runs that overlap it', () => {
    expect(
      covered([
        log('manual', '09-01', '11-01'),
        log('scheduled', '10-26', '11-02'),
      ]),
    ).toEqual([at('09-01'), at('11-02')]);
  });

  it('reaches back when a scheduled run starts earlier', () => {
    expect(
      covered([
        log('manual', '10-31', '11-01'),
        log('scheduled', '10-26', '11-02'),
      ]),
    ).toEqual([at('10-26'), at('11-02')]);
  });

  it('starts over when a scheduled run begins after its end', () => {
    expect(
      covered([
        log('manual', '01-01', '02-01'),
        log('scheduled', '08-01', '11-01'),
      ]),
    ).toEqual([at('08-01'), at('11-01')]);
  });

  it('does not move for a manual run shorter than what it covers', () => {
    expect(
      covered([
        log('scheduled', '10-01', '10-08'),
        log('manual', '10-19', '10-20'),
      ]),
    ).toEqual([at('10-01'), at('10-08')]);
  });

  it('takes a manual run that reaches at least as far back', () => {
    expect(
      covered([
        log('scheduled', '10-26', '11-01'),
        log('manual', '09-01', '11-02'),
      ]),
    ).toEqual([at('09-01'), at('11-02')]);
  });
});

describe('isComplete', () => {
  const now = new Date('2026-12-08T15:00:00Z');
  const from = new Date('2026-12-02T03:00:00Z');
  const endOfYesterday = new Date('2026-12-08T02:59:59Z');

  it.each([
    [{ from, to: endOfYesterday }, true],
    [{ from: new Date(from.getTime() + 1), to: now }, false],
    [{ from, to: new Date(endOfYesterday.getTime() - 1000) }, false],
    [null, false],
  ])('for %p answers %p', (coverage, expected) => {
    expect(isComplete(coverage, from, now)).toBe(expected);
  });
});

describe('jobWindow', () => {
  const now = at('12-08');
  const midnight = (day: string) => new Date(`2026-${day}T03:00:00Z`);
  const endOfYesterday = new Date('2026-12-08T02:59:59Z');
  const coveredUntil = (to: string) => [log('manual', '01-01', to)];

  it('is D-7 to D-1 in Sao Paulo', () => {
    expect(jobWindow([], now)).toEqual({
      from: midnight('12-01'),
      to: endOfYesterday,
    });
  });

  it('stays D-7 after a single missed day', () => {
    expect(jobWindow(coveredUntil('12-06'), now).from).toEqual(
      midnight('12-01'),
    );
  });

  it('starts where the coverage ended when that is older', () => {
    expect(jobWindow(coveredUntil('11-15'), now).from).toEqual(at('11-15'));
  });

  it('never goes back more than 90 days', () => {
    expect(jobWindow(coveredUntil('02-01'), now).from).toEqual(
      midnight('09-09'),
    );
  });
});

describe('ordersToRetry', () => {
  it('takes the failures of the last complete listing and of what came after', () => {
    expect(
      ordersToRetry([
        log('manual', '10-01', '10-02', { errors: [failed('OLD')] }),
        log('scheduled', '10-02', '10-03', { errors: [failed('A')] }),
        log('manual', '10-03', '10-04', {
          listingComplete: false,
          errors: [failed('B'), failed('A')],
        }),
      ]),
    ).toEqual(['A', 'B']);
  });
});
