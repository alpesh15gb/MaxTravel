import {salesRecoveryContext} from "@/lib/sales-recovery-context";
import { prisma } from "@/lib/db";
import { browseWhere, requirePage } from "@/lib/guard";
import { can } from "@/lib/rbac";
import { mapCustomer } from "@/lib/serialize";
import { dateLabel } from "@/lib/dates";
import CustomersClient from "./CustomersClient";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const user = await requirePage("customer:view");
  const where = { mergedIntoId: null, ...browseWhere(user, "branchId", undefined, "assignedToId") };

  const customers = await prisma.customer.findMany({
    where,
    include: { branch: { select: { name: true } }, assignedTo: { select: { name: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <CustomersClient recoveryContext={salesRecoveryContext(user)}
      customers={customers.map(c => ({ ...mapCustomer(c), createdLabel: dateLabel(c.createdAt) }))}
      canCreate={user.permissions.includes("customer:create")}
      canExport={can(user.permissions, "export:data")}
    />
  );
}
