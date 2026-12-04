import { Link } from "@aegis/a11y-core";
import { ClinicLayout } from "../layout/ClinicLayout";

export function NotFoundPage() {
  return (
    <ClinicLayout title="Page not found" pageKey="not-found">
      <h1>Page not found</h1>
      <p>The page you asked for does not exist in this booking demo.</p>
      <p>
        <Link to="/">Go to the home page</Link>, <Link to="/book">book an appointment</Link> or{" "}
        <Link to="/manage">manage a booking</Link>.
      </p>
    </ClinicLayout>
  );
}
