import type { SessionUser } from "./session";

/** Match the list scope: no unassigned branch leaks and either assignment grants access. */
export function canTouchRecord(
  user: SessionUser,
  record: { id?: string; branchId?: string | null; ownerId?: string | null; assignedToId?: string | null },
): boolean {
  const mode = user.accessMode ?? "ASSIGNED";
  if (mode === "ALL") return true;
  if (mode === "BRANCH") return Boolean(user.branchId) && record.branchId === user.branchId;
  return record.ownerId === user.id || record.assignedToId === user.id || Boolean(record.id && user.workRecordIds?.includes(record.id));
}

/** Agency-wide browsing grants operational reads while scoped actions still use canTouchRecord. */
export function canBrowseRecords(user: SessionUser): boolean {
  return user.permissions.includes("records:view-all");
}

export function canReadRecord(user: SessionUser, record: Parameters<typeof canTouchRecord>[1]): boolean {
  return canBrowseRecords(user) || canTouchRecord(user, record);
}

export function canTouchDocument(user:SessionUser,document:{customer:{id?:string;branchId?:string|null;assignedToId?:string|null};visaCaseId?:string|null}){return canTouchRecord(user,document.customer)||Boolean(user.permissions.includes("visa:view")&&document.visaCaseId&&user.workRecordIds?.includes(document.visaCaseId));}
