import { Button } from "../button/Button";

export interface DeveloperViewSwitchProps {
  on: boolean;
  onChange: (on: boolean) => void;
}

/**
 * Toggles the developer layer. A toggle button with aria-pressed; the
 * state is also written as a visible word so it does not rely on colour.
 * When off, the portal renders no developer element at all.
 */
export function DeveloperViewSwitch({ on, onChange }: DeveloperViewSwitchProps) {
  return (
    <Button variant="secondary" aria-pressed={on} onClick={() => onChange(!on)}>
      Developer view
      <span className="aegis-dev-switch__state" aria-hidden="true">
        {on ? "On" : "Off"}
      </span>
    </Button>
  );
}
