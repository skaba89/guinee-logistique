// Aggregate in PostgreSQL rather than summing the first 100 rows in the UI.
// Reuse the established tenant-scoped service transaction; no independent pool.
import type {Prisma} from '../../generated/saas';

export async function aggregateFuelByCurrency(tx:Prisma.TransactionClient,organizationId:string){
 const rows=await tx.$queryRaw<Array<{currency:string;count:bigint;volumeMl:bigint;amountMinor:bigint}>>`
  SELECT currency,count(*) AS count,sum("volumeMl") AS "volumeMl",sum("amountMinor") AS "amountMinor"
  FROM "FuelEntry" WHERE "organizationId"=${organizationId} GROUP BY currency ORDER BY currency
 `;
 return rows.map(row=>({currency:row.currency,count:row.count.toString(),volumeMl:row.volumeMl.toString(),amountMinor:row.amountMinor.toString()}));
}
