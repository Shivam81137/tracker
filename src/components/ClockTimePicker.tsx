import { motion } from 'framer-motion'
import { useState } from 'react'
import { formatTime } from '../lib/date'
import { playUiTick } from '../lib/audio'

type Meridiem = 'AM' | 'PM'
type Mode = 'hour' | 'minute'

interface Draft {
  /** 1..12 — the clock face never shows 0 or 13+. */
  hour12: number
  minute: number
  meridiem: Meridiem
}

interface Props {
  /** 24h `HH:mm`, or `''` when no reminder is set. */
  value: string
  onChange: (value: string) => void
  onDone?: () => void
  label?: string
}

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const
const MINUTE_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const
const MERIDIEMS: Meridiem[] = ['AM', 'PM']

const pad = (n: number) => String(n).padStart(2, '0')

function defaultDraft(): Draft {
  const now = new Date()
  return {
    hour12: now.getHours() % 12 === 0 ? 12 : now.getHours() % 12,
    minute: Math.floor(now.getMinutes() / 5) * 5,
    meridiem: now.getHours() < 12 ? 'AM' : 'PM',
  }
}

function parseValue(value: string): Draft {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return defaultDraft()
  return {
    hour12: h % 12 === 0 ? 12 : h % 12,
    minute: m,
    meridiem: h < 12 ? 'AM' : 'PM',
  }
}

function to24h({ hour12, minute, meridiem }: Draft): string {
  const h24 =
    meridiem === 'AM' ? (hour12 === 12 ? 0 : hour12) : hour12 === 12 ? 12 : hour12 + 12
  return `${pad(h24)}:${pad(minute)}`
}

/** Percentage coordinates on the dial, 12 o'clock at the top. */
function dialPoint(index: number, radius = 38) {
  const angle = ((index * 30 - 90) * Math.PI) / 180
  return { x: 50 + radius * Math.cos(angle), y: 50 + radius * Math.sin(angle) }
}

/**
 * Analog-style time picker: a 1–12 hour face, a five-minute ring and an
 * explicit AM/PM switch. Emits 24h `HH:mm` so the stored task shape is
 * unchanged — only the way you choose the time is 12-hour.
 */
export function ClockTimePicker({ value, onChange, onDone, label = 'Reminder time' }: Props) {
  const [draft, setDraft] = useState<Draft>(() => parseValue(value))
  const [mode, setMode] = useState<Mode>('hour')

  // Presets and Clear live outside this picker; keep the face in step with
  // the incoming value by adjusting state during render (not in an effect).
  const [syncedValue, setSyncedValue] = useState(value)
  if (value !== syncedValue) {
    setSyncedValue(value)
    setDraft(value ? parseValue(value) : defaultDraft())
  }

  const apply = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    onChange(to24h(next))
  }

  const selectedHourIndex = HOURS.indexOf(draft.hour12 as (typeof HOURS)[number])
  const selectedMinuteIndex = Math.round(draft.minute / 5) % 12
  const handIndex = mode === 'hour' ? selectedHourIndex : selectedMinuteIndex
  const hand = dialPoint(handIndex, 33)

  return (
    <div
      className="mt-2 rounded-xl border border-white/[0.08] bg-black/25 p-3"
      role="group"
      aria-label={label}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="metric text-[20px] leading-none tracking-tight text-[#FDE68A]">
          {formatTime(to24h(draft))}
        </span>

        <div
          className="flex rounded-full border border-white/[0.1] bg-white/[0.03] p-0.5"
          role="group"
          aria-label="AM or PM"
        >
          {MERIDIEMS.map((meridiem) => {
            const active = draft.meridiem === meridiem
            return (
              <button
                key={meridiem}
                type="button"
                aria-pressed={active}
                aria-label={`Set ${meridiem}`}
                onClick={() => {
                  playUiTick()
                  apply({ meridiem })
                }}
                className={`metric h-6 rounded-full px-2.5 text-[9px] tracking-[0.14em] transition-colors duration-200 ${
                  active
                    ? 'bg-[#F59E0B] text-[#1a1206]'
                    : 'text-white/55 hover:bg-white/[0.06] hover:text-white/85'
                }`}
                style={active ? { boxShadow: '0 0 18px -8px #F59E0B' } : undefined}
              >
                {meridiem}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-center gap-1">
        {(['hour', 'minute'] as const).map((tab) => {
          const active = mode === tab
          return (
            <button
              key={tab}
              type="button"
              aria-pressed={active}
              onClick={() => {
                playUiTick()
                setMode(tab)
              }}
              className={`metric rounded-full px-2.5 py-1 text-[9px] tracking-[0.16em] uppercase transition-colors duration-200 ${
                active ? 'text-[#FDE68A]' : 'text-white/40 hover:text-white/70'
              }`}
            >
              {tab}
            </button>
          )
        })}
      </div>

      <div className="relative mx-auto mt-1.5 size-[184px]">
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 size-full"
          aria-hidden="true"
        >
          <circle cx="50" cy="50" r="47" fill="rgba(255,255,255,0.02)" stroke="rgba(255,255,255,0.08)" />
          <line
            x1="50"
            y1="50"
            x2={hand.x}
            y2={hand.y}
            stroke="#F59E0B"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.75"
          />
          <circle cx="50" cy="50" r="2" fill="#F59E0B" />
        </svg>

        {HOURS.map((hour, index) => {
          const isHourMode = mode === 'hour'
          const dialValue = isHourMode ? hour : MINUTE_STEPS[index]
          const active = isHourMode ? hour === draft.hour12 : dialValue === draft.minute
          const point = dialPoint(index)
          return (
            <button
              key={hour}
              type="button"
              aria-pressed={active}
              aria-label={isHourMode ? `Set hour to ${hour}` : `Set minutes to ${pad(dialValue)}`}
              onClick={() => {
                playUiTick()
                if (isHourMode) {
                  apply({ hour12: hour })
                  setMode('minute')
                } else {
                  apply({ minute: dialValue })
                }
              }}
              className={`metric absolute grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[10px] transition-colors duration-200 ${
                active
                  ? 'bg-[#F59E0B] text-[#1a1206]'
                  : 'text-white/65 hover:bg-white/[0.07] hover:text-white'
              }`}
              style={{
                left: `${point.x}%`,
                top: `${point.y}%`,
                boxShadow: active ? '0 0 18px -6px #F59E0B' : undefined,
              }}
            >
              {isHourMode ? hour : pad(dialValue)}
            </button>
          )
        })}
      </div>

      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-[9px] leading-snug text-white/40">
          {mode === 'hour' ? 'Pick an hour, then minutes' : 'Pick minutes · 5 min steps'}
        </span>
        {onDone && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              playUiTick()
              onDone()
            }}
            className="metric rounded-full border border-white/[0.1] bg-white/[0.05] px-2.5 py-1 text-[9px] tracking-[0.14em] text-white/75 uppercase transition-colors hover:border-white/20 hover:text-white"
          >
            Done
          </motion.button>
        )}
      </div>
    </div>
  )
}
