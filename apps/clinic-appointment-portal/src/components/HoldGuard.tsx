import { Link, holdExpiredNotice } from "@aegis/a11y-core";
import { ClinicLayout } from "../layout/ClinicLayout";

/** Shown instead of a later step when there is no held time (never chosen, or expired). */
export function HoldGuard({ pageKey, expired }: { pageKey: string; expired: boolean }) {
  const heading = expired ? "Your held time has expired" : "Choose a time first";
  return (
    <ClinicLayout title={heading} pageKey={pageKey}>
      <h1>{heading}</h1>
      <p>{expired ? holdExpiredNotice() : "You need to choose a time before you can continue."}</p>
      <p>
        <Link to="/book/time">Choose a time</Link>
      </p>
    </ClinicLayout>
  );
}
