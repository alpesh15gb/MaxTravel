import { requireSession, jsonError, ApiError, canReadRecord, canTouchRecord } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { optionalId, transactionAudit, text } from "@/lib/transactions";
import { changedFieldNames } from "@/lib/audit-changes";
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireSession("customer:edit");
    const { id } = await ctx.params; const b = await req.json();
    await prisma.$transaction(async tx => {
      const current = await tx.customer.findUnique({ where: { id } });
      if (!current || !canReadRecord(user, current)) throw new ApiError(404, "Customer unavailable.");
      if (current.mergedIntoId) throw new ApiError(409, "Open the retained customer profile before editing.");
      const name = String(b.name ?? current.name).trim(), phone = String(b.phone ?? current.phone).trim(), email = b.email === undefined ? current.email : optionalId(b.email);
      const type = String(b.type ?? current.type), status = String(b.status ?? current.status);
      if (!name || name.length > 150 || !phone || phone.length > 40 || (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) throw new ApiError(400, "Enter a name, phone and valid email.");
      if (!["INDIVIDUAL", "CORPORATE", "SUB_AGENT"].includes(type) || !["ACTIVE", "LEAD", "INACTIVE"].includes(status)) throw new ApiError(400, "Choose a valid type and status.");
      const assignedToId = b.assignedToId === undefined ? current.assignedToId : optionalId(b.assignedToId);
      if (assignedToId !== current.assignedToId) {
        if (!canTouchRecord(user, current) || !["OWNER", "SUPER_ADMIN", "BRANCH_MANAGER"].includes(user.role)) throw new ApiError(403, "Only agency or branch administrators may hand over customer ownership.");
        const owner = assignedToId ? await tx.user.findUnique({ where: { id: assignedToId } }) : null;
        if (!owner?.active || owner.branchId !== current.branchId) throw new ApiError(400, "Choose an active relationship manager in this customer's branch.");
        if (b.handoverWork === true) {
          const journeys=await tx.serviceCase.findMany({where:{customerId:id,ownerId:current.assignedToId??user.id,closedAt:null},select:{id:true}});
          await tx.serviceCase.updateMany({where:{id:{in:journeys.map(journey=>journey.id)}},data:{ownerId:owner.id}});
          for(const journey of journeys)await tx.serviceCaseEvent.create({data:{caseId:journey.id,actorId:user.id,kind:"ASSIGNED",summary:`Case assigned to ${owner.name} through customer work handover`}});
          await tx.salesLead.updateMany({where:{customerId:id,ownerId:current.assignedToId??user.id,stage:{notIn:["WON","LOST"]}},data:{ownerId:owner.id}});
          await tx.booking.updateMany({ where: { customerId: id, ownerId: current.assignedToId ?? user.id }, data: { ownerId: owner.id } });
          await tx.visaCase.updateMany({ where: { customerId: id, ownerId: current.assignedToId ?? user.id }, data: { ownerId: owner.id } });
          await tx.task.updateMany({ where: { workflowTracked: false, customerId: id, ownerId: current.assignedToId ?? user.id, status: { in: ["OPEN", "IN_PROGRESS"] } }, data: { ownerId: owner.id } });
        }
      }
      // City was previously cut at 150 characters with a silent slice, so saving could store something
      // different from what was typed and the edit looked like it had worked. Refuse it instead.
      const city = b.city === undefined ? current.city : text(b.city, "City", 150) ?? "";
      const changes = { name, phone, email, type, status, assignedToId, city, address: b.address === undefined ? current.address : text(b.address, "Address", 1000), companyName: b.companyName === undefined ? current.companyName : text(b.companyName, "Company name", 200) };
      const fields = changedFieldNames(current, changes, ["name", "phone", "email", "type", "status", "assignedToId", "city", "address", "companyName"]);
      if (!fields.length) return;
      await tx.customer.update({ where: { id }, data: changes });
      await transactionAudit(tx, user, "EDIT", "Customer", id, JSON.stringify({ reference: current.code, fields, ...(status !== current.status ? { status: { from: current.status, to: status } } : {}), ...(assignedToId !== current.assignedToId ? { assignment: { from: current.assignedToId, to: assignedToId }, relatedWorkHandover: b.handoverWork === true } : {}) }));
      await tx.activity.create({ data: { customerId: id, actorId: user.id, type: "EDIT", summary: "Customer profile updated", link: `/customers/${id}` } });
    });
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
