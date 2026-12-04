import * as Tabs from "@radix-ui/react-tabs";
import type { ReactNode } from "react";

export interface PanelTab {
  id: string;
  label: string;
  content: ReactNode;
}

export interface PanelTabsProps {
  /** Accessible name of the tab list. */
  label: string;
  tabs: readonly PanelTab[];
  defaultTab?: string | undefined;
}

/**
 * In-page tab panels built on Radix Tabs: arrow keys move between tabs,
 * Home and End jump to the first and last, and the active tab is shown
 * with weight and underline as well as colour. Used only for panels
 * inside a page, never for site navigation.
 */
export function PanelTabs({ label, tabs, defaultTab }: PanelTabsProps) {
  const first = tabs[0];
  if (!first) return null;
  return (
    <Tabs.Root defaultValue={defaultTab ?? first.id} activationMode="manual">
      <Tabs.List className="aegis-tabs__list" aria-label={label}>
        {tabs.map((tab) => (
          <Tabs.Trigger key={tab.id} value={tab.id} className="aegis-tabs__tab">
            {tab.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {tabs.map((tab) => (
        <Tabs.Content key={tab.id} value={tab.id} className="aegis-tabs__panel">
          {tab.content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
