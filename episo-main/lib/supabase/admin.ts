import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Untyped schema on purpose for the MVP (row types live in lib/types.ts).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = SupabaseClient<any, "public", "public", any, any>;

let cached: Db | null = null;

/**
 * Service-role client: bypasses RLS. Use ONLY in server actions / route
 * handlers, and only after an explicit authorization check.
 */
export function adminClient(): Db {
  if (!cached) {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
    cached = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    }) as Db;
  }
  return cached;
}
