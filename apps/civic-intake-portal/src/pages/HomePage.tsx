import { Link, draftKeptForDays } from "@aegis/a11y-core";
import { CivicLayout } from "../layout/CivicLayout";

export function HomePage() {
  return (
    <CivicLayout title="Report a street problem or apply for a permit" pageKey="home">
      <h1>Report a street problem or apply for a permit</h1>
      <p className="civic-lead">
        Tell the city about a broken street light, a pothole, dumped rubbish and other street problems, or apply for a
        street party or skip permit.
      </p>
      <h2>Before you start</h2>
      <ul>
        <li>It takes about 3 minutes and has 4 short steps.</li>
        <li>{draftKeptForDays()}</li>
        <li>You will get a demo tracking ID at the end.</li>
      </ul>
      <p>
        <Link to="/report" className="civic-start">
          Start a report
        </Link>
      </p>
      <h2>Already reported something?</h2>
      <p>
        <Link to="/status">Check the public status board</Link> to see what is happening with reports in your neighbourhood.
      </p>
    </CivicLayout>
  );
}
