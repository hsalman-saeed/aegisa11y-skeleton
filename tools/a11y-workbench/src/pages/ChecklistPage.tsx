import { AUTOMATION_CEILING, useAnnounce } from "@aegis/a11y-core";
import { useEffect, useState } from "react";
import {
  ALL_ITEMS,
  CHECKLIST,
  CHECK_STATES,
  CHECK_STATE_LABELS,
  doneCount,
  readChecklist,
  writeChecklist,
  type CheckState,
  type ChecklistState,
} from "../checklist/items";
import { WorkbenchLayout } from "../layout/WorkbenchLayout";
import { useWorkbench } from "../state/WorkbenchContext";

export function ChecklistPage() {
  const { storage, dataVersion } = useWorkbench();
  const announce = useAnnounce();
  const [state, setState] = useState<ChecklistState>(() => readChecklist(storage));

  useEffect(() => {
    setState(readChecklist(storage));
  }, [storage, dataVersion]);

  const done = doneCount(state);
  const total = ALL_ITEMS.length;

  const choose = (id: string, value: CheckState): void => {
    const next = { ...state, [id]: value };
    setState(next);
    writeChecklist(storage, next);
    announce(`${doneCount(next)} of ${total} checks done.`);
  };

  return (
    <WorkbenchLayout title="Manual checklist">
      <h1>Manual checklist</h1>
      <p>{AUTOMATION_CEILING} These checks are done by a person. Your answers are saved on this device only.</p>
      <p className="wb-progress-text" id="wb-progress">
        {done} of {total} checks done
      </p>
      <div className="wb-progress" aria-hidden="true">
        <div className="wb-progress__bar" style={{ width: `${Math.round((done / total) * 100)}%` }} />
      </div>
      {CHECKLIST.map((group) => (
        <section key={group.id} aria-labelledby={`group-${group.id}`}>
          <h2 id={`group-${group.id}`}>{group.title}</h2>
          {group.items.map((item) => {
            const current = state[item.id] ?? "not_checked";
            return (
              <fieldset key={item.id} className="wb-check" aria-describedby={`${item.id}-what ${item.id}-expect ${item.id}-why`}>
                <legend className="aegis-field__legend">{item.title}</legend>
                <dl className="wb-check__details">
                  <dt>What to do</dt>
                  <dd id={`${item.id}-what`}>{item.whatToDo}</dd>
                  <dt>What a pass looks like</dt>
                  <dd id={`${item.id}-expect`}>{item.passLooksLike}</dd>
                  <dt>Why it matters</dt>
                  <dd id={`${item.id}-why`}>{item.whyItMatters}</dd>
                </dl>
                <ul className="wb-radios">
                  {CHECK_STATES.map((value) => {
                    const id = `${item.id}-option-${value}`;
                    return (
                      <li key={value} className="aegis-checkbox">
                        <input
                          className="aegis-checkbox__input"
                          type="radio"
                          id={id}
                          name={item.id}
                          value={value}
                          checked={current === value}
                          onChange={() => choose(item.id, value)}
                        />
                        <label className="aegis-checkbox__label" htmlFor={id}>
                          {CHECK_STATE_LABELS[value]}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            );
          })}
        </section>
      ))}
    </WorkbenchLayout>
  );
}
