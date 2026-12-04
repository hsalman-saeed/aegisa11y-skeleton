import { Button, useMediaQuery } from "@aegis/a11y-core";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { DEMO_DATES, DEMO_TIMES, type Slot } from "../fixtures/clinic-fixtures";
import { slotsFor } from "../state/availability";
import { formatDayLong, formatDayShort } from "./format";

/**
 * Keyboard-operable time grid. One cell is in the tab order at a time
 * (roving tabindex). Arrow keys move between cells, Home and End jump to
 * the start and end of a row, Ctrl+Home and Ctrl+End to the first and
 * last cell. Below 900 px it shows one day with Previous day and Next day
 * buttons. Nothing needs dragging.
 */

export const NARROW_GRID_QUERY = "(max-width: 899px)";

export interface SlotGridProps {
  practitionerId: string;
  practitionerName: string;
  /** The slot currently held or booked, shown as "Held for you" or "Your current time". */
  selectedSlotId: string | null;
  selectedLabel: string;
  /** When rescheduling: the booked time, shown as "Your current time" and not choosable. */
  currentSlotId?: string | null | undefined;
  isFree: (slotId: string) => boolean;
  onChoose: (slotId: string) => void;
}

type Cell = { row: number; col: number };

export function SlotGrid({ practitionerId, practitionerName, selectedSlotId, selectedLabel, currentSlotId, isFree, onChoose }: SlotGridProps) {
  const narrow = useMediaQuery(NARROW_GRID_QUERY);
  const slots = slotsFor(practitionerId);
  const bySlotKey = new Map<string, Slot>(slots.map((s) => [s.start, s]));
  const selectedIndex = slots.findIndex((s) => s.id === (selectedSlotId ?? currentSlotId));
  const selectedDate = selectedIndex >= 0 ? DEMO_DATES.indexOf(slots[selectedIndex]?.start.slice(0, 10) ?? "") : -1;

  const [dayIndex, setDayIndex] = useState(selectedDate >= 0 ? selectedDate : 0);
  const dates = narrow ? DEMO_DATES.slice(dayIndex, dayIndex + 1) : DEMO_DATES;
  const firstCol = narrow ? dayIndex : 0;

  const initial = (): Cell => {
    if (selectedIndex >= 0) {
      const s = slots[selectedIndex];
      const row = DEMO_TIMES.indexOf(s?.start.slice(11) ?? "");
      const col = DEMO_DATES.indexOf(s?.start.slice(0, 10) ?? "");
      if (row >= 0 && col >= 0) return { row, col };
    }
    return { row: 0, col: firstCol };
  };
  const [focus, setFocus] = useState<Cell>(initial);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const moved = useRef(false);

  // Keep the roving cell inside the visible day on narrow screens.
  const activeCol = narrow ? dayIndex : focus.col;
  const active: Cell = { row: focus.row, col: activeCol };

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    refs.current.get(`${active.row}:${active.col}`)?.focus();
  });

  const move = (row: number, col: number): void => {
    const r = Math.max(0, Math.min(DEMO_TIMES.length - 1, row));
    const minCol = narrow ? dayIndex : 0;
    const maxCol = narrow ? dayIndex : DEMO_DATES.length - 1;
    const c = Math.max(minCol, Math.min(maxCol, col));
    moved.current = true;
    setFocus({ row: r, col: c });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    const { row, col } = active;
    const last = DEMO_TIMES.length - 1;
    const handled = (() => {
      switch (event.key) {
        case "ArrowRight":
          move(row, col + 1);
          return true;
        case "ArrowLeft":
          move(row, col - 1);
          return true;
        case "ArrowDown":
          move(row + 1, col);
          return true;
        case "ArrowUp":
          move(row - 1, col);
          return true;
        case "Home":
          if (event.ctrlKey) move(0, narrow ? dayIndex : 0);
          else move(row, narrow ? dayIndex : 0);
          return true;
        case "End":
          if (event.ctrlKey) move(last, narrow ? dayIndex : DEMO_DATES.length - 1);
          else move(row, narrow ? dayIndex : DEMO_DATES.length - 1);
          return true;
        default:
          return false;
      }
    })();
    if (handled) event.preventDefault();
  };

  const changeDay = (delta: number): void => {
    const next = Math.max(0, Math.min(DEMO_DATES.length - 1, dayIndex + delta));
    setDayIndex(next);
    setFocus({ row: focus.row, col: next });
  };

  const dateAt = DEMO_DATES[dayIndex] ?? DEMO_DATES[0] ?? "";

  return (
    <div className="clinic-grid">
      {narrow ? (
        <div className="clinic-grid__day-nav">
          <Button
            variant="secondary"
            disabled={dayIndex === 0}
            disabledReason="This is the first day."
            onClick={() => changeDay(-1)}
          >
            Previous day
          </Button>
          <p className="clinic-grid__day" aria-live="polite">
            {formatDayLong(dateAt)}
          </p>
          <Button
            variant="secondary"
            disabled={dayIndex === DEMO_DATES.length - 1}
            disabledReason="This is the last day."
            onClick={() => changeDay(1)}
          >
            Next day
          </Button>
        </div>
      ) : null}
      <table className="clinic-grid__table" role="grid" aria-label={`Times with ${practitionerName}`}>
        <thead>
          <tr>
            <th scope="col">Time</th>
            {dates.map((date) => (
              <th key={date} scope="col">
                <span aria-hidden="true">{formatDayShort(date)}</span>
                <span className="aegis-visually-hidden">{formatDayLong(date)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DEMO_TIMES.map((time, row) => (
            <tr key={time}>
              <th scope="row">{time}</th>
              {dates.map((date, i) => {
                const col = firstCol + i;
                const slot = bySlotKey.get(`${date}T${time}`);
                const key = `${row}:${col}`;
                const isActive = active.row === row && active.col === col;
                if (!slot) {
                  return (
                    <td key={date} role="gridcell">
                      Not offered
                    </td>
                  );
                }
                const mine = slot.id === selectedSlotId;
                const current = slot.id === currentSlotId && !mine;
                const free = mine || (!current && isFree(slot.id));
                const status = mine ? selectedLabel : current ? "Your current time" : free ? "Available" : "Taken";
                return (
                  <td key={date} role="gridcell" className={mine ? "clinic-cell clinic-cell--mine" : free ? "clinic-cell" : "clinic-cell clinic-cell--taken"}>
                    <Button
                      variant="secondary"
                      ref={(el: HTMLButtonElement | null) => {
                        if (el) refs.current.set(key, el);
                        else refs.current.delete(key);
                      }}
                      tabIndex={isActive ? 0 : -1}
                      aria-pressed={mine}
                      disabled={!free}
                      onKeyDown={onKeyDown}
                      onFocus={() => {
                        if (!isActive) setFocus({ row, col });
                      }}
                      onClick={() => {
                        setFocus({ row, col });
                        if (!mine) onChoose(slot.id);
                      }}
                    >
                      <span className="aegis-visually-hidden">{formatDayLong(date)},</span>{" "}
                      <span className="clinic-cell__time">{time}</span>{" "}
                      <span className="clinic-cell__status">{status}</span>
                    </Button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
