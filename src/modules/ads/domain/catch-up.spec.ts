import { addDays } from '../../../common/calendar/sao-paulo-calendar';
import { jobWindow, manualWindow } from './catch-up';
import type { SyncLog } from './sync-log';

const at = (day: string) => new Date(`${day}T15:00:00Z`);

function read(
  from: string,
  to: string,
  startedOn: string,
  rest: Partial<SyncLog> = {},
) {
  return {
    syncedFrom: from,
    syncedTo: to,
    startedAt: at(startedOn),
    listingComplete: true,
    errors: [],
    ...rest,
  } as unknown as SyncLog;
}

describe('jobWindow', () => {
  it('reads from D-8 to D-1', () => {
    expect(jobWindow([], at('2026-12-12'))).toEqual({
      from: '2026-12-04',
      to: '2026-12-11',
    });
  });

  it('goes back to the first day nobody read', () => {
    const logs = [read('2026-12-03', '2026-12-10', '2026-12-11')];

    expect(jobWindow(logs, at('2027-01-01'))).toEqual({
      from: '2026-12-11',
      to: '2026-12-31',
    });
  });

  it('finds a hole between two covered stretches', () => {
    const logs = [
      read('2026-11-01', '2026-11-10', '2026-11-11'),
      read('2026-11-15', '2026-12-11', '2026-12-12'),
    ];

    expect(jobWindow(logs, at('2026-12-12')).from).toBe('2026-11-11');
  });

  it('never reaches more than 179 days back', () => {
    const logs = [read('2026-01-01', '2026-01-02', '2026-01-03')];

    expect(jobWindow(logs, at('2026-12-12')).from).toBe(
      addDays('2026-12-12', -179),
    );
  });

  it('ignores a hole older than Shopee can still answer', () => {
    const logs = [
      read('2026-01-01', '2026-01-02', '2026-01-03'),
      read('2026-06-01', '2026-12-11', '2026-12-12'),
    ];

    expect(jobWindow(logs, at('2026-12-12')).from).toBe('2026-12-04');
  });

  it('is not stretched by a campaign that keeps failing', () => {
    const logs = [
      read('2026-11-01', '2026-12-11', '2026-12-12', {
        errors: [
          {
            campaignId: '900',
            from: '2026-11-01',
            to: '2026-12-11',
            code: 'error_param',
          },
        ],
      }),
    ];

    expect(jobWindow(logs, at('2026-12-12')).from).toBe('2026-12-04');
  });
});

describe('manualWindow', () => {
  it('reads only the days asked on a shop never synced', () => {
    expect(manualWindow([], 7, at('2026-12-12'))).toEqual({
      from: '2026-12-06',
      to: '2026-12-12',
    });
  });

  it('stretches back to the first missed day', () => {
    const logs = [read('2026-11-01', '2026-11-21', '2026-11-21')];

    expect(manualWindow(logs, 7, at('2026-12-12')).from).toBe('2026-11-21');
  });

  it('keeps a longer period that was asked', () => {
    const logs = [read('2026-11-01', '2026-11-21', '2026-11-22')];

    expect(manualWindow(logs, 90, at('2026-12-12')).from).toBe('2026-09-14');
  });
});
