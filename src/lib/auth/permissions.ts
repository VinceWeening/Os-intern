export const PERMISSIONS = [
  {
    key: "day.open",
    label: "Dagoverzicht bekijken",
    description:
      "Dagnotities, autoritten, mee-eters en verspilling van toegewezen vestigingen bekijken.",
    available: true,
  },
  {
    key: "day.edit",
    label: "Dagoverzicht invullen",
    description:
      "Een dagoverzicht maken en wijzigen binnen toegewezen vestigingen.",
    available: true,
  },
  {
    key: "cash.open",
    label: "Kassa-afslag openen",
    description: "Het onderdeel Kassa-afslag gebruiken.",
    available: true,
  },
  {
    key: "cash.submit",
    label: "Afslag invullen en indienen",
    description: "Tellen, concepten bewaren en definitief indienen.",
    available: true,
  },
  {
    key: "cash.read_own",
    label: "Eigen afsluitingen bekijken",
    description: "Eigen afsluitingen binnen toegestane vestigingen bekijken.",
    available: true,
  },
  {
    key: "cash.read_all",
    label: "Afsluitingen van collega’s bekijken",
    description:
      "Afsluitingen van anderen binnen toegestane vestigingen bekijken, tot 2 dagen terug.",
    available: true,
  },
  {
    key: "cash.archive",
    label: "Volledig archief bekijken",
    description:
      "Alle oudere afsluitingen van toegestane vestigingen bekijken, zonder grens van 2 dagen.",
    available: true,
  },
  {
    key: "cash.review",
    label: "Afsluitingen controleren",
    description: "Een ingediende afslag als gecontroleerd markeren.",
    available: true,
  },
  {
    key: "cash.reopen",
    label: "Afsluitingen heropenen",
    description: "Een afslag met een verplichte reden heropenen.",
    available: true,
  },
  {
    key: "cash.reports",
    label: "Rapportage bekijken",
    description:
      "Maandoverzicht met omzet, fooi en tekorten per vestiging, inclusief export.",
    available: true,
  },
  {
    key: "cash.shared_account",
    label: "Gedeelde kassacomputer",
    description:
      "Account dat op de kassacomputer blijft ingelogd. Bij elke afslag kiest de medewerker zijn naam. Geldt niet voor beheerders.",
    available: true,
  },
  {
    key: "users.create",
    label: "Medewerkers toevoegen",
    description:
      "Nieuwe accounts maken met een rol zonder beheerdertoegang, met alleen rechten die je zelf ook hebt en binnen je eigen vestigingen. Bestaande gebruikers en wachtwoorden blijven bij de beheerder.",
    available: true,
  },
] as const;
export type Permission = (typeof PERMISSIONS)[number]["key"];
export type AccessRole = {
  id: string;
  name: string;
  description: string;
  is_admin: boolean;
  all_locations: boolean;
  permissions: string[];
  version: number;
};
export function hasPermission(role: AccessRole, permission: Permission) {
  return role.is_admin || role.permissions.includes(permission);
}
// Administrators hold every permission but always act as themselves.
export function isSharedAccount(role: AccessRole) {
  return !role.is_admin && role.permissions.includes("cash.shared_account");
}
export function validPermissions(values: unknown): values is Permission[] {
  return (
    Array.isArray(values) &&
    values.every((value) => PERMISSIONS.some((item) => item.key === value)) &&
    (!values.some((value) => value.startsWith("cash.")) ||
      values.includes("cash.open")) &&
    (!values.includes("day.edit") || values.includes("day.open"))
  );
}

// Shared-account mode is an identity setting and adding people is a
// management power; both can only be assigned through a role.
export const EXTRA_PERMISSIONS = PERMISSIONS.filter(
  (item) => item.key !== "cash.shared_account" && item.key !== "users.create",
);

// Roles someone may give to a new account. Mirrors private.may_assign_new in
// the database, which decides; this only keeps the choice list honest.
export function assignableRoles<T extends AccessRole>(creator: AccessRole, roles: T[]): T[] {
  if (creator.is_admin) return roles;
  if (!creator.permissions.includes("users.create")) return [];
  return roles.filter(
    (role) =>
      !role.is_admin &&
      (!role.all_locations || creator.all_locations) &&
      role.permissions.every(
        (key) => key === "cash.shared_account" || creator.permissions.includes(key),
      ),
  );
}
export function effectiveRole(
  role: AccessRole,
  grants: { permission: string; expires_at: string | null }[],
  now = Date.now(),
): AccessRole {
  const extra = grants
    .filter(
      (g) =>
        EXTRA_PERMISSIONS.some((p) => p.key === g.permission) &&
        (g.expires_at === null || Date.parse(g.expires_at) > now),
    )
    .map((g) => g.permission);
  return {
    ...role,
    permissions: [
      ...new Set([
        ...role.permissions,
        ...extra,
        ...(extra.some((key) => key.startsWith("cash.")) ? ["cash.open"] : []),
        ...(extra.includes("day.edit") ? ["day.open"] : []),
      ]),
    ],
  };
}
