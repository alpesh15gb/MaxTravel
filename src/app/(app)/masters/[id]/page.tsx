import {notFound,redirect} from "next/navigation";
import {requirePage,ApiError,canReadRecord,canTouchRecord} from "@/lib/guard";
import {prisma} from "@/lib/db";
import {readMaster} from "@/lib/customer-master";
import {loadCustomer360} from "@/lib/customer360";
import {readTrips} from "@/lib/trips-read";
import CustomerMasterWorkspace from "@/components/CustomerMasterWorkspace";
export const dynamic="force-dynamic";
export default async function MasterPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{tab?:string;traveller?:string}>}){
 const user=await requirePage("customer:view"),{id}=await params;
 const alias=await prisma.customer.findUnique({where:{id}});if(alias?.mergedIntoId&&canReadRecord(user,alias))redirect("/masters/"+alias.mergedIntoId);
 let data;try{data=await readMaster(prisma,user,id,true);}catch(e){if(e instanceof ApiError&&e.status===404)notFound();throw e;}
 const legacy=await loadCustomer360(id,user);if(!legacy)notFound();
 const trips=(await readTrips(user,{customerId:id})).rows;
 const inScope=Boolean(alias&&canTouchRecord(user,alias));
 const can=(p:string)=>user.permissions.some(x=>x===p);
 const scoped=(p:string)=>inScope&&can(p);
 const q=await searchParams;const aliases:Record<string,string>={payments:"accounts",refunds:"accounts",money:"accounts",tickets:"trips",journeys:"trips",cases:"trips",visa:"trips",details:"profile",documents:"documents",notes:"activity"};const desired=aliases[q.tab??""]??q.tab??"trips";const allowed=["trips","profile","activity",...(data.permissions.viewTravellers?["travellers"]:[]),...(data.permissions.viewDocuments?["documents"]:[]),...(scoped("payment:view")?["accounts"]:[])];const initialTab=allowed.includes(desired)?desired:"trips";
 return <CustomerMasterWorkspace initialTab={initialTab} initialTravellerId={q.traveller??""} key={id+":"+initialTab+":"+(q.traveller??"")} initial={data} legacy={legacy} trips={trips} perms={{sensitive:scoped("sensitive:view"),record:scoped("payment:record"),createVisa:scoped("visa:create"),createTicket:scoped("ticketing:create"),createTask:scoped("task:create"),requestDocs:scoped("document:upload"),finance:scoped("payment:view"),invoice:scoped("invoice:create"),editCustomer:can("customer:edit"),editNotes:scoped("customer:edit"),visibleTabs:[...(scoped("document:view")?["documents"]:[]),...(can("visa:view")?["visa"]:[]),...(can("ticketing:view")?["tickets","trips"]:[]),...(scoped("payment:view")?["payments"]:[]),...(scoped("refund:view")?["refunds"]:[])]}}/>;
}
