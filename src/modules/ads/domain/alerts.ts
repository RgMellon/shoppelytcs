import { addDays, dayOf } from '../../../common/calendar/sao-paulo-calendar';
import type { Campaign } from './campaign';
import {
  coveredDays,
  failedWithin,
  freshness,
  pendingFailures,
  unreadSettings,
  type Freshness,
} from './coverage';
import { daysIn, type DayWindow } from './day-window';
import { totalsOf } from './metrics';
import { compareIds, rankBySpend, type CampaignDay } from './ranking';
import type { SyncLog } from './sync-log';

const NO_CONVERSION_DAYS = 7;
const ROAS_DAYS = 30;
const MINIMUM_ROAS = 1;
const BALANCE_DAYS = 7;
const MINIMUM_DAYS_OF_BALANCE = 2;

export interface CampaignAlert {
  type: 'no_conversion' | 'low_roas';
  reason: string;
  campaignId: string;
  name: string | null;
  from: string;
  to: string;
  expense: number;
  clicks: number;
  directOrders: number;
  directGmv: number;
  directRoas: number | null;
}

export interface BalanceAlert {
  type: 'low_balance';
  reason: string;
  balance: number;
  averageDailyExpense: number;
  daysLeft: number;
}

export function closedDays(count: number, now: Date): DayWindow {
  const today = dayOf(now);
  return { from: addDays(today, -count), to: addDays(today, -1) };
}

export function alertsWindow(now: Date) {
  return closedDays(ROAS_DAYS, now);
}

export function alertsFreshness(
  campaigns: Campaign[],
  logs: SyncLog[],
  now: Date,
): Freshness {
  const window = alertsWindow(now);
  const base = freshness(logs, window, now);
  const unread = unreadSettings(logs);
  const unchecked = campaigns.filter(
    (campaign) => campaign.isListed && unread.has(campaign.campaignId),
  );
  if (!unchecked.length) return base;
  const failed = new Set([
    ...failedWithin(pendingFailures(logs), window),
    ...unchecked.map((campaign) => campaign.campaignId),
  ]);
  return { ...base, complete: false, failedCampaigns: failed.size };
}

export function campaignAlerts(
  campaigns: Campaign[],
  days: CampaignDay[],
  now: Date,
): CampaignAlert[] {
  const running = campaigns.filter(
    (campaign) => campaign.status === 'ongoing' && campaign.isListed,
  );
  const evaluate = (
    type: CampaignAlert['type'],
    window: DayWindow,
    fires: (expense: number, orders: number, gmv: number) => boolean,
    reason: (expense: string) => string,
  ): CampaignAlert[] =>
    rankBySpend(running, within(days, window))
      .filter(
        ({ expense, direct }) =>
          expense > 0 && fires(expense, direct.orders, direct.gmv),
      )
      .map(({ campaign, expense, clicks, direct }) => ({
        type,
        reason: reason(reais(expense)),
        campaignId: campaign.campaignId,
        name: campaign.name,
        ...window,
        expense,
        clicks,
        directOrders: direct.orders,
        directGmv: direct.gmv,
        directRoas: direct.roas,
      }));
  return [
    ...evaluate(
      'no_conversion',
      closedDays(NO_CONVERSION_DAYS, now),
      (_, orders) => orders === 0,
      (expense) =>
        `Gastou ${expense} nos últimos ${NO_CONVERSION_DAYS} dias sem nenhum pedido direto`,
    ),
    ...evaluate(
      'low_roas',
      alertsWindow(now),
      (expense, _, gmv) => gmv / expense < MINIMUM_ROAS,
      (expense) =>
        `Gastou ${expense} nos últimos ${ROAS_DAYS} dias e vendeu menos do que gastou`,
    ),
  ].sort(
    (a, b) =>
      b.expense - a.expense ||
      compareIds(a.campaignId, b.campaignId) ||
      a.type.localeCompare(b.type),
  );
}

export function checkBalance(
  balance: number,
  days: CampaignDay[],
  logs: SyncLog[],
  now: Date,
): { checked: boolean; alert: BalanceAlert | null } {
  const window = closedDays(BALANCE_DAYS, now);
  const covered = coveredDays(logs);
  const read = new Set(daysIn(window).filter((day) => covered.has(day)));
  if (!read.size) return { checked: false, alert: null };
  const spent = totalsOf(days.filter((day) => read.has(day.date))).expense;
  const spentCents = Math.round(spent * 100);
  const low =
    Math.round(balance * 100) * read.size <
    MINIMUM_DAYS_OF_BALANCE * spentCents;
  if (!low || !spentCents) {
    return {
      checked: !failedWithin(pendingFailures(logs), window).length,
      alert: null,
    };
  }
  const average = spent / read.size;
  return {
    checked: true,
    alert: {
      type: 'low_balance',
      reason: `O saldo de ${reais(balance)} não cobre ${MINIMUM_DAYS_OF_BALANCE} dias do gasto médio de ${reais(average)}`,
      balance,
      averageDailyExpense: Math.round(average * 100) / 100,
      daysLeft: Math.round((balance / average) * 100) / 100,
    },
  };
}

function within(days: CampaignDay[], { from, to }: DayWindow) {
  return days.filter((day) => day.date >= from && day.date <= to);
}

function reais(amount: number) {
  return `R$ ${amount.toFixed(2).replace('.', ',')}`;
}
