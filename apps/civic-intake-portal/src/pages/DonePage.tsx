import { Button, Link, Notice, RECORD_NOT_SAVED, RECORD_SAVED_ON_DEVICE, useRouter } from "@aegis/a11y-core";
import { routeReport } from "../fixtures/civic-routing";
import { CivicLayout } from "../layout/CivicLayout";
import { useCivic } from "../state/CivicStore";

export function DonePage() {
  const { report, lastSubmission, dispatch } = useCivic();
  const { navigate } = useRouter();
  const trackingId = lastSubmission?.trackingId ?? report.trackingId;

  if (report.phase !== "Submitted" || trackingId === null) {
    return (
      <CivicLayout title="No report has been sent yet" pageKey="done">
        <h1>No report has been sent yet</h1>
        <p>
          <Link to="/report">Start or continue a report</Link>
        </p>
      </CivicLayout>
    );
  }

  const saved = lastSubmission?.saved ?? true;
  const routing = routeReport(report.answers.categoryId, report.answers.severity === "" ? "medium" : report.answers.severity);

  return (
    <CivicLayout title="Report received" pageKey="done">
      <div className="civic-confirmation">
        <h1>Report received</h1>
        <p className="civic-confirmation__label">Your demo tracking ID</p>
        <p className="civic-confirmation__id">{trackingId}</p>
      </div>
      {saved ? (
        <Notice tone="success" label="Saved">
          {RECORD_SAVED_ON_DEVICE}
        </Notice>
      ) : (
        <Notice tone="warning" label="Not saved on this device">
          {RECORD_NOT_SAVED}
        </Notice>
      )}
      <h2>What happens next</h2>
      <p>
        In a real service the {routing.departmentName} would look at it with {routing.priorityLabel.toLowerCase()} priority.
        You can follow it on the status board.
      </p>
      <p>
        <Link to="/status">View the status board</Link>
      </p>
      <div className="aegis-button-row">
        <Button
          variant="secondary"
          onClick={() => {
            dispatch({ type: "RESET" });
            navigate("/report");
          }}
        >
          Start another report
        </Button>
      </div>
    </CivicLayout>
  );
}
