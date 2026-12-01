import { PageReady } from "@/components/page-performance";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { assignableRoles } from "@/lib/auth/permissions";
import { StaffCreate } from "@/components/admin/staff-create";
import "@/components/admin/admin.css";

export const metadata = { title: "Medewerker toevoegen" };
export const dynamic = "force-dynamic";

// For roles with 'Medewerkers toevoegen'. The database checks every choice
// again; this page only shows what the user may give.
export default async function AddStaffPage() {
  const { supabase, role } = await requirePermission("users.create");
  if (role.is_admin) redirect("/gebruikersbeheer");
  const [roles, locations] = await Promise.all([
    supabase.from("app_roles").select("*").order("name"),
    supabase.from("locations").select("*").order("name"),
  ]);
  if (roles.error || locations.error) throw new Error("ADD_STAFF_UNAVAILABLE");
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">NIEUWE COLLEGA</span>
          <h1>
            Medewerker toevoegen<span>.</span>
          </h1>
          <p>
            Maak een account voor een nieuwe collega of kassacomputer. Wijzigingen aan
            bestaande accounts en wachtwoorden doet de beheerder.
          </p>
        </div>
      </div>
      <StaffCreate
        roles={assignableRoles(role, roles.data ?? [])}
        locations={locations.data ?? []}
      />
      <PageReady />
    </>
  );
}
