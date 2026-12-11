import { requireRole } from "@/lib/auth";
import { AdminNav } from "./admin-nav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin", "/admin");
  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:grid-cols-[200px_1fr] md:px-8 md:py-12">
      <AdminNav />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
