import { Link } from "@aegis/a11y-core";
import { CivicLayout } from "../layout/CivicLayout";

export function NotFoundPage() {
  return (
    <CivicLayout title="Page not found" pageKey="not-found">
      <h1>Page not found</h1>
      <p>If you typed the web address, check it is correct.</p>
      <p>
        <Link to="/">Go to the home page</Link> or <Link to="/status">view the status board</Link>.
      </p>
    </CivicLayout>
  );
}
