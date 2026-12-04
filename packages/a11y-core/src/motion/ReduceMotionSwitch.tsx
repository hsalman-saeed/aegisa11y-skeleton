import { Button } from "../button/Button";
import { useMotion } from "./MotionContext";

/** The in-app reduce-motion switch. Works alongside the system setting. */
export function ReduceMotionSwitch() {
  const { switchOn, setSwitchOn } = useMotion();
  return (
    <Button variant="secondary" aria-pressed={switchOn} onClick={() => setSwitchOn(!switchOn)}>
      Reduce motion
      <span className="aegis-dev-switch__state" aria-hidden="true">
        {switchOn ? "On" : "Off"}
      </span>
    </Button>
  );
}
