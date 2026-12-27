import { useMemo } from 'react';

export interface Point {
  label: string;
  value: number;
}

// Палитра для категориальных графиков (донат, столбцы по категориям).
export const PALETTE = [
  '#3b6cf6',
  '#2f855a',
  '#c98a1f',
  '#e5484d',
  '#8b5cf6',
  '#0ea5e9',
  '#ec4899',
  '#14b8a6',
];

// Хук: достраивает ряд по дням до непрерывной оси за N дней (заполняет нули).
export function useDailySeries(raw: { day: string; value: number }[], days = 30): Point[] {
  return useMemo(() => {
    const map = new Map<string, number>();
    for (const r of raw) map.set(r.day, r.value);
    const out: Point[] = [];
    const today = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const label = `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
      out.push({ label, value: map.get(key) ?? 0 });
    }
    return out;
  }, [raw, days]);
}
