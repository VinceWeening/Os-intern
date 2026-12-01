import { beforeEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getUser: vi.fn(),
  assurance: vi.fn(),
  profile: vi.fn(),
  grants: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: (callback: unknown) => callback }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(path); },
  notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/lib/config", () => ({ getPublicConfig: () => ({}) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: auth.getUser, mfa: { getAuthenticatorAssuranceLevel: auth.assurance } },
    from: (table: string) => ({
      select: () => ({
        eq: () => table === "profiles" ? { single: auth.profile } : auth.grants(),
      }),
    }),
  }),
}));
import { requireStaff } from "@/lib/auth/session";

beforeEach(() => {
  vi.resetAllMocks();
  auth.getUser.mockResolvedValue({
    data: { user: { id: "test", factors: [{ factor_type: "totp", status: "verified" }] } },
  });
  auth.assurance.mockResolvedValue({ data: { currentLevel: "aal2" } });
  auth.profile.mockResolvedValue({ data: {
    active: true, app_roles: { permissions: ["cash.open"], is_admin: false },
  } });
  auth.grants.mockResolvedValue({ data: [] });
});

it("starts permission grants while the profile is still loading", async () => {
  let release = () => {};
  auth.profile.mockImplementation(() => new Promise((resolve) => {
    release = () => resolve({ data: { active: true, app_roles: { permissions: ["cash.open"] } } });
  }));
  const staff = requireStaff();
  await vi.waitFor(() => expect(auth.profile).toHaveBeenCalledOnce());
  expect(auth.grants).toHaveBeenCalledOnce();
  release();
  expect((await staff).role.permissions).toContain("cash.open");
});

it("still rejects password-only sessions when all reads run in parallel", async () => {
  auth.assurance.mockResolvedValue({ data: { currentLevel: "aal1" } });
  await expect(requireStaff()).rejects.toThrow("/authenticator");
});

it("fails closed when individual permissions cannot be loaded", async () => {
  auth.grants.mockResolvedValue({ error: { code: "unavailable" } });
  await expect(requireStaff()).rejects.toThrow("USER_PERMISSIONS_UNAVAILABLE");
});

it("still rejects deactivated accounts", async () => {
  auth.profile.mockResolvedValue({ data: { active: false } });
  await expect(requireStaff()).rejects.toThrow("/geen-toegang");
});
