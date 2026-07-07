/**
 * Base B20 (Beryl) mainnet activation schedule per Base B20 docs.
 * @see https://docs.base.org/base-chain/network-information/b20
 */
export const B20_MAINNET_ACTIVATION_AT = new Date('2026-07-08T18:00:00.000Z');

export type ActivationCountdown = {
  totalMs: number;
  past: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

export function formatActivationCountdown(now = new Date()): ActivationCountdown {
  const totalMs = B20_MAINNET_ACTIVATION_AT.getTime() - now.getTime();
  const past = totalMs <= 0;
  const remaining = Math.max(0, totalMs);

  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  const seconds = Math.floor((remaining % 60_000) / 1000);

  return { totalMs, past, days, hours, minutes, seconds };
}

export function formatActivationScheduleLabel(): string {
  return B20_MAINNET_ACTIVATION_AT.toLocaleString('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

export function padCountdownUnit(value: number): string {
  return String(value).padStart(2, '0');
}
