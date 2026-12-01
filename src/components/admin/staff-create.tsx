"use client";
import { useState } from "react";
import type { AccessRole } from "@/lib/auth/permissions";
import type { Location } from "@/lib/supabase/database.types";
import { UserCreate } from "./user-create";

// The add-staff form on its own page: "Sluiten" starts a fresh, empty form.
export function StaffCreate({
  roles,
  locations,
}: {
  roles: AccessRole[];
  locations: Location[];
}) {
  const [round, setRound] = useState(0);
  if (roles.length === 0)
    return (
      <section className="panel">
        <p>
          Er is nog geen rol die je mag geven. Vraag de beheerder een rol te maken met
          alleen rechten die jij ook hebt.
        </p>
      </section>
    );
  return (
    <UserCreate
      key={round}
      staffMode
      roles={roles}
      locations={locations}
      onClose={() => setRound((value) => value + 1)}
    />
  );
}
