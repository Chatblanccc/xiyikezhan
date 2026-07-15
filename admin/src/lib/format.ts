import type { MoneyCents } from '@xiyi/contracts';
import dayjs from 'dayjs';

const currencyFormatter = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
  minimumFractionDigits: 2,
});

export function formatMoney(value: MoneyCents | number): string {
  return currencyFormatter.format(value / 100);
}

export function formatDateTime(value: string): string {
  return dayjs(value).format('MM-DD HH:mm');
}

export function formatTime(value: string): string {
  return dayjs(value).format('HH:mm');
}

export function formatRelativeMinutes(value: string): string {
  const minutes = Math.max(0, dayjs().diff(dayjs(value), 'minute'));
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  return formatDateTime(value);
}

export function maskPhone(phone: string): string {
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
}
