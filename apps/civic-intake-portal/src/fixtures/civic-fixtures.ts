/**
 * Synthetic civic data. Every name, place and record here is made up.
 * No real people, addresses, phone numbers or email addresses are used.
 */

export type RequestType = "issue" | "permit";

export interface Department {
  id: string;
  name: string;
  description: string;
}

export interface ServiceCategory {
  id: string;
  name: string;
  requestType: RequestType;
  departmentId: string;
}

export type SeverityId = "low" | "medium" | "high" | "urgent-hazard";

export interface Severity {
  id: SeverityId;
  label: string;
  priorityLabel: string;
  /** When true, the form shows the emergency services notice. */
  showsEmergencyNotice: boolean;
}

export interface Neighbourhood {
  id: string;
  name: string;
}

export type ReportStatus = "Received" | "Routed" | "In progress" | "Resolved";

export interface SeededReport {
  trackingId: string;
  categoryId: string;
  neighbourhoodId: string;
  severity: SeverityId;
  status: ReportStatus;
  summary: string;
  lastUpdate: string;
}

export const GENERAL_SERVICES_ID = "general-services";

export const DEPARTMENTS: readonly Department[] = [
  { id: "street-lighting", name: "Street Lighting team", description: "Street lights and lamp posts" },
  { id: "roads-footpaths", name: "Roads and Footpaths team", description: "Road surfaces, kerbs and footpaths" },
  { id: "waste-recycling", name: "Waste and Recycling team", description: "Bin collections and litter" },
  { id: "parks-trees", name: "Parks and Trees team", description: "Parks, play areas and street trees" },
  { id: "water-drainage", name: "Water and Drainage team", description: "Drains, gullies and surface water" },
  { id: "community-safety", name: "Community Safety team", description: "Noise, graffiti and anti-social behaviour" },
  { id: "events-permits", name: "Events and Permits team", description: "Street events and temporary permits" },
  { id: GENERAL_SERVICES_ID, name: "General Services", description: "Anything not covered by another team" },
];

export const CATEGORIES: readonly ServiceCategory[] = [
  { id: "streetlight-out", name: "Street light not working", requestType: "issue", departmentId: "street-lighting" },
  { id: "pothole", name: "Pothole or damaged road", requestType: "issue", departmentId: "roads-footpaths" },
  { id: "broken-footpath", name: "Broken or uneven footpath", requestType: "issue", departmentId: "roads-footpaths" },
  { id: "missed-bin", name: "Missed bin collection", requestType: "issue", departmentId: "waste-recycling" },
  { id: "fly-tipping", name: "Dumped rubbish", requestType: "issue", departmentId: "waste-recycling" },
  { id: "fallen-tree", name: "Fallen or dangerous tree", requestType: "issue", departmentId: "parks-trees" },
  { id: "play-area-damage", name: "Damaged play equipment", requestType: "issue", departmentId: "parks-trees" },
  { id: "blocked-drain", name: "Blocked drain or flooding", requestType: "issue", departmentId: "water-drainage" },
  { id: "graffiti", name: "Graffiti", requestType: "issue", departmentId: "community-safety" },
  { id: "noise", name: "Noise complaint", requestType: "issue", departmentId: "community-safety" },
  { id: "street-party", name: "Street party permit", requestType: "permit", departmentId: "events-permits" },
  { id: "skip-placement", name: "Skip placement permit", requestType: "permit", departmentId: "events-permits" },
  { id: "other", name: "Something else", requestType: "issue", departmentId: GENERAL_SERVICES_ID },
];

export const SEVERITIES: readonly Severity[] = [
  { id: "low", label: "Low", priorityLabel: "Low", showsEmergencyNotice: false },
  { id: "medium", label: "Medium", priorityLabel: "Medium", showsEmergencyNotice: false },
  { id: "high", label: "High", priorityLabel: "High", showsEmergencyNotice: false },
  { id: "urgent-hazard", label: "Urgent hazard", priorityLabel: "Urgent", showsEmergencyNotice: true },
];

export const NEIGHBOURHOODS: readonly Neighbourhood[] = [
  { id: "alder-heights", name: "Alder Heights" },
  { id: "brookfield", name: "Brookfield" },
  { id: "cedar-point", name: "Cedar Point" },
  { id: "dunmore-green", name: "Dunmore Green" },
  { id: "elm-quarter", name: "Elm Quarter" },
  { id: "foxglove-park", name: "Foxglove Park" },
];

export const SEEDED_REPORTS: readonly SeededReport[] = [
  { trackingId: "DEMO-CIV-4F7K", categoryId: "streetlight-out", neighbourhoodId: "alder-heights", severity: "medium", status: "Resolved", summary: "Light outside the library is flickering", lastUpdate: "2026-11-28" },
  { trackingId: "DEMO-CIV-8M2Q", categoryId: "pothole", neighbourhoodId: "brookfield", severity: "high", status: "In progress", summary: "Deep pothole near the bus stop", lastUpdate: "2026-12-01" },
  { trackingId: "DEMO-CIV-A3RT", categoryId: "missed-bin", neighbourhoodId: "cedar-point", severity: "low", status: "Resolved", summary: "Recycling bin not collected on Tuesday", lastUpdate: "2026-11-27" },
  { trackingId: "DEMO-CIV-B9WX", categoryId: "fallen-tree", neighbourhoodId: "dunmore-green", severity: "urgent-hazard", status: "Routed", summary: "Large branch blocking the path", lastUpdate: "2026-12-02" },
  { trackingId: "DEMO-CIV-C1HN", categoryId: "graffiti", neighbourhoodId: "elm-quarter", severity: "low", status: "Received", summary: "Graffiti on the underpass wall", lastUpdate: "2026-12-03" },
  { trackingId: "DEMO-CIV-D6PZ", categoryId: "blocked-drain", neighbourhoodId: "foxglove-park", severity: "high", status: "In progress", summary: "Water pooling across the road after rain", lastUpdate: "2026-12-02" },
  { trackingId: "DEMO-CIV-E2VG", categoryId: "broken-footpath", neighbourhoodId: "alder-heights", severity: "medium", status: "Routed", summary: "Raised paving slab near the school", lastUpdate: "2026-12-01" },
  { trackingId: "DEMO-CIV-F5JS", categoryId: "noise", neighbourhoodId: "brookfield", severity: "low", status: "Received", summary: "Late-night noise from a building site", lastUpdate: "2026-12-03" },
  { trackingId: "DEMO-CIV-G7KD", categoryId: "street-party", neighbourhoodId: "cedar-point", severity: "low", status: "In progress", summary: "Request to close a side street for a party", lastUpdate: "2026-11-30" },
  { trackingId: "DEMO-CIV-H0MB", categoryId: "play-area-damage", neighbourhoodId: "dunmore-green", severity: "high", status: "Resolved", summary: "Broken swing seat in the play area", lastUpdate: "2026-11-25" },
  { trackingId: "DEMO-CIV-J4TC", categoryId: "fly-tipping", neighbourhoodId: "elm-quarter", severity: "medium", status: "Routed", summary: "Old furniture left beside the lane", lastUpdate: "2026-12-02" },
  { trackingId: "DEMO-CIV-K8YE", categoryId: "skip-placement", neighbourhoodId: "foxglove-park", severity: "low", status: "Received", summary: "Permit for a skip outside a house", lastUpdate: "2026-12-03" },
];
