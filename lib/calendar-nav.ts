// UbatKu — one-shot context for an explicit Calendar navigation. The calendar
// page is preserved by Activity, so the initial query alone cannot tell an
// Activity reveal from a fresh "View in calendar" / nav tap. The links set
// this flag just before navigating; the calendar consumes it once on mount or
// reveal and then falls back to its normal URL-driven props.
export const CALENDAR_CONTEXT_KEY = "ubatku:calendar-context";

export type CalendarContext = {
  rekodId?: string;
  tarikh?: string;
};

export function setCalendarContext(context: CalendarContext): void {
  try {
    window.sessionStorage.setItem(
      CALENDAR_CONTEXT_KEY,
      JSON.stringify(context),
    );
  } catch {
    // best-effort; the URL still carries the record/day
  }
}
