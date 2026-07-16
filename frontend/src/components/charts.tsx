import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

// Простые интерактивные SVG-графики без внешних зависимостей.
// Цвета берём из CSS-переменных темы, поэтому графики автоматически
// подстраиваются под светлую/тёмную тему.
// Временные ряды поддерживают зум колесом мыши и перетаскивание (пан),
// у всех графиков при наведении показывается всплывающая подсказка.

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

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// Обёртка-карточка для графика с заголовком.
export function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <div className="chart-card">
      <div className="chart-head">
        <h3>{title}</h3>
        {subtitle && <span className="muted">{subtitle}</span>}
      </div>
      {children}
    </div>
  );
}

// KPI-карточка с крупным числом.
export function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-value" style={accent ? { color: accent } : undefined}>
        {value}
      </div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function isEmpty(data: Point[]): boolean {
  return !data.length || data.every((d) => d.value === 0);
}

function EmptyState() {
  return <p className="muted chart-empty">Нет данных</p>;
}

// Всплывающая подсказка (позиционируется внутри контейнера графика).
interface Tip {
  x: number;
  y: number;
  title: string;
  body: string;
}

function Tooltip({ tip }: { tip: Tip | null }) {
  if (!tip) return null;
  return (
    <div className="chart-tooltip" style={{ left: tip.x, top: tip.y }}>
      <span className="tt-title">{tip.title}</span>
      <span className="tt-body">{tip.body}</span>
    </div>
  );
}

// ---- Зум/пан для временных рядов ----------------------------------------

interface View {
  start: number;
  count: number;
}

function useZoomPan(total: number, minCount = 2) {
  const [view, setView] = useState<View>({ start: 0, count: total });
  const [dragging, setDragging] = useState(false);
  const viewRef = useRef(view);
  viewRef.current = view;
  const dragRef = useRef<{ downX: number; downStart: number; width: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Сброс окна при смене данных.
  useEffect(() => {
    setView({ start: 0, count: total });
  }, [total]);

  const zoomAt = useCallback(
    (frac: number, deltaY: number) => {
      setView((v) => {
        const factor = deltaY < 0 ? 0.85 : 1 / 0.85; // вверх — приблизить
        let count = Math.round(v.count * factor);
        count = clamp(count, minCount, total);
        const pivot = v.start + frac * v.count; // индекс под курсором
        const start = clamp(Math.round(pivot - frac * count), 0, total - count);
        return { start, count };
      });
    },
    [total, minCount]
  );

  // Зум колесом мыши. Слушатель нативный и не пассивный — иначе preventDefault
  // не остановит прокрутку страницы.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const frac = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      zoomAt(frac, e.deltaY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // Перетаскивание (пан) — слушаем на window, чтобы не терять курсор за краем.
  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const deltaFrac = (e.clientX - d.downX) / d.width;
      const deltaIdx = -deltaFrac * viewRef.current.count;
      const start = clamp(
        Math.round(d.downStart + deltaIdx),
        0,
        total - viewRef.current.count
      );
      setView((v) => ({ ...v, start }));
    };
    const onUp = () => {
      dragRef.current = null;
      setDragging(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging, total]);

  const beginDrag = useCallback((clientX: number, width: number) => {
    dragRef.current = { downX: clientX, downStart: viewRef.current.start, width };
    setDragging(true);
  }, []);

  const reset = useCallback(() => setView({ start: 0, count: total }), [total]);

  const zoomed = view.count < total;
  return { view, containerRef, beginDrag, dragging, reset, zoomed };
}

// ---- Линейный график (тренд по дням) ------------------------------------

const VB_W = 640;

export function LineChart({
  data,
  color = PALETTE[0],
  height = 180,
}: {
  data: Point[];
  color?: string;
  height?: number;
}) {
  const gradId = useId();
  const { view, containerRef, beginDrag, dragging, reset, zoomed } = useZoomPan(data.length);
  const [tip, setTip] = useState<Tip | null>(null);
  const [active, setActive] = useState<number | null>(null);

  if (isEmpty(data)) return <EmptyState />;

  const visible = data.slice(view.start, view.start + view.count);
  const padX = 8;
  const padY = 12;
  const max = Math.max(...visible.map((d) => d.value), 1);
  const innerW = VB_W - padX * 2;
  const innerH = height - padY * 2;
  const step = visible.length > 1 ? innerW / (visible.length - 1) : 0;

  const coords = visible.map((d, i) => {
    const x = visible.length > 1 ? padX + step * i : VB_W / 2;
    const y = padY + innerH - (d.value / max) * innerH;
    return [x, y] as const;
  });

  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
  const area =
    `M${coords[0][0]},${padY + innerH} ` +
    coords.map(([x, y]) => `L${x},${y}`).join(' ') +
    ` L${coords[coords.length - 1][0]},${padY + innerH} Z`;

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    if (dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const j = visible.length > 1 ? Math.round(frac * (visible.length - 1)) : 0;
    const [xv, yv] = coords[j];
    setActive(j);
    setTip({
      x: (xv / VB_W) * rect.width,
      y: (yv / height) * rect.height,
      title: visible[j].label,
      body: `Значение: ${visible[j].value}`,
    });
  }

  function clear() {
    setTip(null);
    setActive(null);
  }

  return (
    <div
      ref={containerRef}
      className={`chart-interactive ${dragging ? 'dragging' : ''}`}
      onMouseMove={handleMove}
      onMouseLeave={clear}
      onMouseDown={(e) => {
        beginDrag(e.clientX, e.currentTarget.getBoundingClientRect().width);
        clear();
      }}
      onDoubleClick={reset}
      title="Колесо мыши — зум, перетаскивание — сдвиг, двойной клик — сброс"
    >
      <svg
        className="chart-svg"
        viewBox={`0 0 ${VB_W} ${height}`}
        role="img"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradId})`} />
        <path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {active !== null && (
          <line
            x1={coords[active][0]}
            y1={padY}
            x2={coords[active][0]}
            y2={padY + innerH}
            stroke={color}
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.5"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {coords.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={active === i ? 4 : 2.5} fill={color} />
        ))}
      </svg>
      {zoomed && <span className="chart-badge">{visible.length} из {data.length}</span>}
      <Tooltip tip={tip} />
    </div>
  );
}

// ---- Вертикальные столбцы (тренд по дням) --------------------------------

export function BarChart({
  data,
  color = PALETTE[0],
  height = 180,
}: {
  data: Point[];
  color?: string;
  height?: number;
}) {
  const { view, containerRef, beginDrag, dragging, reset, zoomed } = useZoomPan(data.length);
  const [tip, setTip] = useState<Tip | null>(null);
  const [active, setActive] = useState<number | null>(null);

  if (isEmpty(data)) return <EmptyState />;

  const visible = data.slice(view.start, view.start + view.count);
  const padY = 12;
  const gap = 2;
  const max = Math.max(...visible.map((d) => d.value), 1);
  const innerH = height - padY * 2;
  const slot = VB_W / visible.length;
  const barW = Math.max(slot - gap, 1);

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    if (dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const j = clamp(Math.floor(frac * visible.length), 0, visible.length - 1);
    const h = (visible[j].value / max) * innerH;
    setActive(j);
    setTip({
      x: ((slot * j + slot / 2) / VB_W) * rect.width,
      y: ((padY + innerH - h) / height) * rect.height,
      title: visible[j].label,
      body: `Значение: ${visible[j].value}`,
    });
  }

  function clear() {
    setTip(null);
    setActive(null);
  }

  return (
    <div
      ref={containerRef}
      className={`chart-interactive ${dragging ? 'dragging' : ''}`}
      onMouseMove={handleMove}
      onMouseLeave={clear}
      onMouseDown={(e) => {
        beginDrag(e.clientX, e.currentTarget.getBoundingClientRect().width);
        clear();
      }}
      onDoubleClick={reset}
      title="Колесо мыши — зум, перетаскивание — сдвиг, двойной клик — сброс"
    >
      <svg
        className="chart-svg"
        viewBox={`0 0 ${VB_W} ${height}`}
        role="img"
        preserveAspectRatio="none"
      >
        {visible.map((d, i) => {
          const h = (d.value / max) * innerH;
          const x = slot * i + gap / 2;
          const y = padY + innerH - h;
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={barW}
              height={h}
              rx="1.5"
              fill={color}
              opacity={active === null || active === i ? 1 : 0.45}
            />
          );
        })}
      </svg>
      {zoomed && <span className="chart-badge">{visible.length} из {data.length}</span>}
      <Tooltip tip={tip} />
    </div>
  );
}

// ---- Горизонтальные столбцы с подписями (топы, категории) ----------------

export function HBarChart({ data }: { data: Point[] }) {
  const [active, setActive] = useState<number | null>(null);
  if (isEmpty(data)) return <EmptyState />;

  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="hbar-list">
      {data.map((d, i) => (
        <div
          className={`hbar-row ${active === i ? 'active' : ''}`}
          key={i}
          onMouseEnter={() => setActive(i)}
          onMouseLeave={() => setActive(null)}
          title={`${d.label}: ${d.value}${total ? ` (${Math.round((d.value / total) * 100)}%)` : ''}`}
        >
          <span className="hbar-label">{d.label}</span>
          <div className="hbar-track">
            <div
              className="hbar-fill"
              style={{
                width: `${(d.value / max) * 100}%`,
                background: PALETTE[i % PALETTE.length],
              }}
            />
          </div>
          <span className="hbar-value">{d.value}</span>
        </div>
      ))}
    </div>
  );
}

// ---- Кольцевая диаграмма (доля по категориям) + легенда ------------------

export function DonutChart({ data }: { data: Point[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <EmptyState />;

  const size = 160;
  const r = 60;
  const stroke = 26;
  const c = 2 * Math.PI * r;
  let offset = 0;

  function moveTip(e: React.MouseEvent, i: number, frac: number) {
    const host = (e.currentTarget as SVGElement).closest('.donut-wrap') as HTMLElement;
    const rect = host.getBoundingClientRect();
    setActive(i);
    setTip({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      title: data[i].label,
      body: `${data[i].value} (${Math.round(frac * 100)}%)`,
    });
  }

  return (
    <div className="donut-wrap">
      <svg className="donut-svg" viewBox={`0 0 ${size} ${size}`} role="img">
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {data.map((d, i) => {
            const frac = d.value / total;
            const dash = frac * c;
            const seg = (
              <circle
                key={i}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={PALETTE[i % PALETTE.length]}
                strokeWidth={active === i ? stroke + 6 : stroke}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-offset}
                opacity={active === null || active === i ? 1 : 0.5}
                onMouseMove={(e) => moveTip(e, i, frac)}
                onMouseLeave={() => {
                  setActive(null);
                  setTip(null);
                }}
              >
                <title>{`${d.label}: ${d.value} (${Math.round(frac * 100)}%)`}</title>
              </circle>
            );
            offset += dash;
            return seg;
          })}
        </g>
        <text
          x="50%"
          y="50%"
          className="donut-center"
          textAnchor="middle"
          dominantBaseline="central"
        >
          {active !== null ? data[active].value : total}
        </text>
      </svg>
      <ul className="legend">
        {data.map((d, i) => (
          <li
            key={i}
            className={active === i ? 'active' : ''}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
          >
            <span className="legend-dot" style={{ background: PALETTE[i % PALETTE.length] }} />
            {d.label}
            <span className="muted"> — {d.value} ({Math.round((d.value / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
      <Tooltip tip={tip} />
    </div>
  );
}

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
