import { Button, Link, SummaryList, useRouter } from "@aegis/a11y-core";
import { useEffect } from "react";
import { CATEGORIES, NEIGHBOURHOODS, SEVERITIES } from "../fixtures/civic-fixtures";
import { routeReport } from "../fixtures/civic-routing";
import { CivicLayout } from "../layout/CivicLayout";
import { useCivic } from "../state/CivicStore";
import { allComplete, type ReportStep } from "../state/report-machine";

const formatNoticed = (date: string, time: string): string => {
  if (!date) return "Not given";
  const [y, m, d] = date.split("-").map(Number);
  const label = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return time ? `${label} at ${time}` : label;
};

export function CheckPage() {
  const { report, dispatch, submit } = useCivic();
  const { navigate } = useRouter();
  const complete = allComplete(report.answers);

  useEffect(() => {
    if (complete && report.phase !== "Submitted") dispatch({ type: "REVIEW" });
  }, [complete, report.phase, dispatch]);

  if (report.phase === "Submitted") {
    return (
      <CivicLayout title="This report has been sent" pageKey="check">
        <h1>This report has been sent</h1>
        <p>
          <Link to="/report/done">View your confirmation</Link>
        </p>
      </CivicLayout>
    );
  }

  if (!complete) {
    return (
      <CivicLayout title="Your report is not finished yet" pageKey="check">
        <h1>Your report is not finished yet</h1>
        <p>Some answers are missing, so there is nothing to check yet.</p>
        <p>
          <Link to="/report">Continue your report</Link>
        </p>
      </CivicLayout>
    );
  }

  const a = report.answers;
  const category = CATEGORIES.find((c) => c.id === a.categoryId);
  const routing = routeReport(a.categoryId, a.severity === "" ? "medium" : a.severity);
  const change = (step: ReportStep) => () => dispatch({ type: "GO_TO_STEP", step });

  return (
    <CivicLayout title="Check your answers before sending (step 4 of 4)" pageKey="check">
      <p className="civic-step-count">Step 4 of 4</p>
      <h1>Check your answers before sending</h1>
      <SummaryList
        rows={[
          { key: "Request type", value: a.requestType === "permit" ? "Apply for a permit" : "Report a problem", changeTo: "/report", onChange: change(1) },
          { key: "Category", value: category?.name ?? "Something else", changeTo: "/report", onChange: change(1) },
          { key: "Location", value: a.location, changeTo: "/report", onChange: change(2) },
          { key: "Neighbourhood", value: NEIGHBOURHOODS.find((n) => n.id === a.neighbourhoodId)?.name ?? "", changeTo: "/report", onChange: change(2) },
          { key: "How serious", value: SEVERITIES.find((s) => s.id === a.severity)?.label ?? "", changeTo: "/report", onChange: change(2) },
          { key: "When noticed", value: formatNoticed(a.noticedDate, a.noticedTime), changeTo: "/report", onChange: change(2) },
          { key: "Description", value: a.description, changeTo: "/report", onChange: change(3) },
          { key: "Email address", value: a.email.trim() || "Not given", changeTo: "/report", onChange: change(3) },
        ]}
      />
      <h2>Where your report will go</h2>
      <SummaryList
        rows={[
          { key: "Department", value: routing.departmentName },
          { key: "Priority", value: routing.priorityLabel },
        ]}
      />
      <p>This demo does not send your report anywhere. It is kept only on this device.</p>
      <div className="aegis-button-row">
        <Button
          onClick={() => {
            const outcome = submit();
            if (outcome) navigate("/report/done");
          }}
        >
          Send report
        </Button>
      </div>
    </CivicLayout>
  );
}
