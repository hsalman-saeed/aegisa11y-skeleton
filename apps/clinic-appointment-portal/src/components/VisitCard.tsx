import { SummaryList } from "@aegis/a11y-core";
import type { BookingRecord } from "../state/booking-machine";
import { bookingRows } from "./booking-rows";

/** The printable visit card. Print styles keep only this card on paper. */
export function VisitCard({ record }: { record: BookingRecord }) {
  return (
    <section className="clinic-visit-card" aria-labelledby="visit-card-title">
      <h2 id="visit-card-title">Visit card</h2>
      <p className="clinic-visit-card__ref">
        Booking reference <strong>{record.reference}</strong>
      </p>
      <SummaryList rows={bookingRows({ ...record }, false)} />
      <p className="clinic-visit-card__note">Bring this card or the reference with you. Arrive five minutes early.</p>
    </section>
  );
}
