/**
 * Public entry point of the shared accessible foundation.
 * Applications import only from here.
 */
import "./themes/themes.css";

export * from "./constants/limits";
export * from "./constants/copy";
export * from "./ids/generator";
export { DEFAULT_TEST_SEED } from "./ids/seed";
export * from "./draft-storage/storage";

export * from "./themes/tokens";
export * from "./themes/contrast";

export { Router, Link, useRouter, type RouterState, type RouterProps, type LinkProps } from "./router/Router";
export { AegisRoot, type AegisRootProps } from "./shell/AegisRoot";
export { PageShell, SKIP_LINK_TEXT, MAIN_CONTENT_ID, type PageShellProps, type NavItem } from "./shell/PageShell";
export { AnnouncerProvider, useAnnounce, type Announce, type Politeness } from "./announcer/LiveAnnouncer";
export { MotionProvider, useMotion, type MotionState, type MotionProviderProps } from "./motion/MotionContext";
export { ReduceMotionSwitch } from "./motion/ReduceMotionSwitch";
export { useMediaQuery } from "./hooks/useMediaQuery";

export { Button, type ButtonProps, type ButtonVariant } from "./button/Button";
export { TextField, Field, type TextFieldProps } from "./fields/TextField";
export { TextAreaField, type TextAreaFieldProps } from "./fields/TextAreaField";
export { SelectField, type SelectFieldProps, type SelectOption } from "./fields/SelectField";
export { CheckboxGroupField, type CheckboxGroupFieldProps, type CheckboxOption } from "./fields/CheckboxGroupField";
export { DateTimeField, type DateTimeFieldProps, type DateTimeValue } from "./fields/DateTimeField";
export { ErrorSummary, type ErrorSummaryProps, type ErrorSummaryItem } from "./error-summary/ErrorSummary";
export { ConfirmDialog, type ConfirmDialogProps } from "./dialog/ConfirmDialog";
export { PanelTabs, type PanelTabsProps, type PanelTab } from "./menu-tabs/PanelTabs";
export { Notice, type NoticeProps, type NoticeTone } from "./notice/Notice";
export { SummaryList, type SummaryListProps, type SummaryRow } from "./summary-list/SummaryList";
export { DeveloperViewSwitch, type DeveloperViewSwitchProps } from "./dev-view-switch/DeveloperViewSwitch";
export { AegisGuide } from "./aegis-guide/AegisGuide";
export { AuditDrawer, type AuditDrawerProps, type KiroItem } from "./dev-layer/AuditDrawer";
