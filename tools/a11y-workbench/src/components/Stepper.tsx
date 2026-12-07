import type { StepStatus } from "@aegis/advisor-proxy/contract";
import type { StepView } from "../advisor/stepper";

/** A distinct shape for every status, so status never depends on colour. */
function StatusShape({ status }: { status: StepStatus }) {
  const common = { className: `wb-shape wb-shape--${status.replace(/[^a-z]+/gi, "-").toLowerCase()}`, viewBox: "0 0 20 20", "aria-hidden": true, focusable: false } as const;
  switch (status) {
    case "Not reached":
      return (
        <svg {...common}>
          <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case "Running":
      return (
        <svg {...common}>
          <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor" />
        </svg>
      );
    case "Passed":
      return (
        <svg {...common}>
          <path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "Blocked":
      return (
        <svg {...common}>
          <path d="M7 2h6l5 5v6l-5 5H7l-5-5V7z" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M6 10h8" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case "Failed":
      return (
        <svg {...common}>
          <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case "Skipped (simulated)":
      return (
        <svg {...common}>
          <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
        </svg>
      );
    case "Recorded":
      return (
        <svg {...common}>
          <path d="M15 10a5 5 0 1 1-1.5-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M14 3v4h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

/** The five-step guardrail stepper. Each step shows a shape, a status word and a plain reason. */
export function Stepper({ steps }: { steps: readonly StepView[] }) {
  return (
    <section aria-labelledby="wb-stepper-title" className="wb-panel">
      <h3 id="wb-stepper-title">Guardrail steps</h3>
      <ol className="wb-stepper">
        {steps.map((step) => (
          <li key={step.step} className="wb-stepper__step" data-status={step.status}>
            <StatusShape status={step.status} />
            <div>
              <p className="wb-stepper__title">
                {step.step}. {step.title}
              </p>
              <p className="wb-stepper__status">
                <span className="wb-stepper__label">{step.status}</span>
                {step.detail ? `: ${step.detail}` : null}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
