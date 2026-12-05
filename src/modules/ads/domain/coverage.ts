import { dayOf } from '../../../common/calendar/sao-paulo-calendar';
import { daysIn, type DayWindow } from './day-window';
import type { SyncLog } from './sync-log';

export type PendingFailures = Map<string, Set<string>>;

export interface Freshness {
  complete: boolean;
  lastSyncedAt: Date | null;
  failedCampaigns: number;
}

export const NEVER_SYNCED: Freshness = {
  complete: false,
  lastSyncedAt: null,
  failedCampaigns: 0,
};

export function coveredDays(logs: SyncLog[]): Set<string> {
  const covered = new Set<string>();
  for (const log of logs) {
    if (!log.listingComplete) continue;
    const startedOn = dayOf(log.startedAt);
    for (const day of daysIn({ from: log.syncedFrom, to: log.syncedTo })) {
      if (day < startedOn) covered.add(day);
    }
  }
  return covered;
}

export function pendingFailures(logs: SyncLog[]): PendingFailures {
  const pending: PendingFailures = new Map();
  for (const log of logs) {
    if (log.listingComplete) forgetReread(pending, log);
    for (const { campaignId, from, to } of log.errors) {
      if (!campaignId || !from || !to) continue;
      const days = pending.get(campaignId) ?? new Set<string>();
      for (const day of daysIn({ from, to })) days.add(day);
      pending.set(campaignId, days);
    }
  }
  return pending;
}

export function daysReadOf(logs: SyncLog[], campaignId: string): Set<string> {
  const read = new Set<string>();
  for (const log of logs) {
    if (!log.listingComplete || !log.campaignIds.includes(campaignId)) continue;
    const startedOn = dayOf(log.startedAt);
    for (const day of daysIn({ from: log.syncedFrom, to: log.syncedTo })) {
      if (day < startedOn) read.add(day);
    }
  }
  for (const day of pendingFailures(logs).get(campaignId) ?? []) {
    read.delete(day);
  }
  return read;
}

export function unreadSettings(logs: SyncLog[]): Set<string> {
  const unread = new Set<string>();
  for (const log of logs) {
    const failed = new Set(
      log.errors.flatMap((error) =>
        error.campaignId && !error.from ? [error.campaignId] : [],
      ),
    );
    if (log.listingComplete) {
      for (const campaignId of log.campaignIds) unread.delete(campaignId);
    }
    for (const campaignId of failed) unread.add(campaignId);
  }
  return unread;
}

export function failedWithin(
  pending: PendingFailures,
  window: DayWindow,
): string[] {
  return [...pending]
    .filter(([, days]) =>
      [...days].some((day) => day >= window.from && day <= window.to),
    )
    .map(([campaignId]) => campaignId);
}

export function freshness(
  logs: SyncLog[],
  window: DayWindow,
  now: Date,
  campaignId?: string,
): Freshness {
  const failed = failedWithin(pendingFailures(logs), window).filter(
    (id) => !campaignId || id === campaignId,
  );
  const today = dayOf(now);
  const read =
    window.from === today
      ? wasReadToday(logs, today)
      : allCovered(logs, window, today);
  return {
    complete: read && !failed.length,
    lastSyncedAt: lastSyncedAt(logs),
    failedCampaigns: failed.length,
  };
}

export function lastSyncedAt(logs: SyncLog[]): Date | null {
  return logs.reduce<Date | null>(
    (latest, log) =>
      log.status !== 'failed' &&
      log.finishedAt &&
      (!latest || log.finishedAt > latest)
        ? log.finishedAt
        : latest,
    null,
  );
}

function allCovered(logs: SyncLog[], window: DayWindow, today: string) {
  const covered = coveredDays(logs);
  return daysIn(window).every((day) => day >= today || covered.has(day));
}

function wasReadToday(logs: SyncLog[], today: string) {
  return logs.some(
    (log) =>
      log.listingComplete &&
      dayOf(log.startedAt) === today &&
      log.syncedFrom <= today &&
      log.syncedTo >= today,
  );
}

function forgetReread(pending: PendingFailures, log: SyncLog) {
  for (const campaignId of log.campaignIds) {
    const days = pending.get(campaignId);
    if (!days) continue;
    for (const day of days) {
      if (day >= log.syncedFrom && day <= log.syncedTo) days.delete(day);
    }
    if (!days.size) pending.delete(campaignId);
  }
}
