import { ROLE_ACCESS, type RoleKey } from "./permissions";

/** Explain the effective role permissions at the point where an owner grants them. */
export function roleDescription(key: string, permissions: string[]) {
  const scope = ROLE_ACCESS[key as RoleKey] ?? "ASSIGNED";
  const parts = [scope === "ALL" ? "Agency-wide access to permitted records." : scope === "BRANCH" ? "Branch-scoped actions apply to the assigned branch." : "Scoped actions apply to assigned records."];
  if (permissions.includes("records:view-all") && scope !== "ALL") parts.unshift("Can browse trips and customers across the agency.");
  if (key === "READ_ONLY") parts.push("View-only access.");
  parts.push(permissions.includes("finance:internal") ? "Can view financial data in their scope." : "Financial data is restricted.");
  if (permissions.includes("hr:view")) parts.push("Can view employee salary and bank details.");
  parts.push(["OWNER", "SUPER_ADMIN"].includes(key) ? "Can create accounts and change staff access." : "Cannot change staff login access.");
  return parts.join(" ");
}
