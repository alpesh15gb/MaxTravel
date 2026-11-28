import {canReadRecord,canTouchRecord} from "@/lib/guard";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "@/lib/session";
import { loadCustomer360 } from "@/lib/customer360";
import { can } from "@/lib/rbac";
import Customer360View from "./Customer360View";
import { prisma } from "@/lib/db";
import { AuditTrailLink } from "@/components/AuditTrailLink";

export const dynamic = "force-dynamic";

export default async function Customer360Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getServerSession();
  if (!user) redirect("/login");
  if (!can(user.permissions, "customer:view")) {
    return <div className="p-10 text-sm text-rose-700">You do not have permission to view customers.</div>;
  }
  const { id } = await params;
  const alias=await prisma.customer.findUnique({where:{id}});
  if(alias?.mergedIntoId&&canReadRecord(user,alias))redirect(`/masters/${alias.mergedIntoId}`);
  const inScope = Boolean(alias && canTouchRecord(user, alias));
  const scoped = (permission: Parameters<typeof can>[1]) => inScope && can(user.permissions, permission);
  const { tab } = await searchParams;
  const data = await loadCustomer360(id, user);
  if (!data) notFound();

  return (
    <>
    <Customer360View
      secondaryActions={scoped("audit:view")||scoped("payment:view")?<>
        <AuditTrailLink entity="Customer" entityId={id} allowed={scoped("audit:view")} />
        {scoped("payment:view")&&<a className="btn-secondary" href={`/reports?report=statement&customerId=${encodeURIComponent(id)}`}>Customer statement</a>}
      </>:undefined}
      data={data}
      owners={inScope && ["OWNER", "SUPER_ADMIN", "BRANCH_MANAGER"].includes(user.role) ? await prisma.user.findMany({where:{active:true,branchId:(await prisma.customer.findUniqueOrThrow({where:{id}})).branchId},select:{id:true,name:true},orderBy:{name:"asc"}}) : []}
      perms={{
        sensitive: scoped("sensitive:view"),
        invoice: scoped("invoice:create"),
        editCustomer: can(user.permissions, "customer:edit"),
        editNotes: scoped("customer:edit"),
        finance: scoped("payment:view"),
        visibleTabs: ["overview", "notes", ...(scoped("traveller:view") ? ["travellers"] : []), ...(can(user.permissions, "visa:view") ? ["visa"] : []), ...(can(user.permissions, "ticketing:view") ? ["tickets", "trips"] : []), ...(scoped("document:view") ? ["documents"] : []), ...(scoped("payment:view") ? ["payments"] : []), ...(scoped("refund:view") ? ["refunds"] : []), ...(scoped("task:view") ? ["tasks"] : []), ...(scoped("payment:view") && scoped("sensitive:view") ? ["activity"] : [])],
        record: scoped("payment:record"),
        createVisa: scoped("visa:create"),
        createTicket: scoped("ticketing:create"),
        createTask: scoped("task:create"),
        requestDocs: scoped("customer:edit") || scoped("document:upload"),
      }}
      initialTab={tab}
      permsExtra={{
        addTraveller: scoped("traveller:create"),
        editTraveller: scoped("traveller:edit"),
        export: can(user.permissions, "export:data"),
      }}
    />
    </>
  );
}
