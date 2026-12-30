import "server-only";
import { one } from "@/lib/db";

/** Ce que le public peut savoir d'une décharge : jamais le nom ni les coordonnées du donateur. */
export type PublicReceipt = { number: string; issued_at: Date; revoked: boolean; org: string; amount: number; currency: string; received_on: string };
export const checkReceipt = (field: "number" | "public_id", value: string) =>
  one<PublicReceipt>(`select number, issued_at, revoked_at is not null revoked, data->'org'->>'name' org, (data->>'amount')::bigint amount, data->>'currency' currency, data->>'receivedOn' received_on from receipts where ${field}::text = $1`, [value]);
