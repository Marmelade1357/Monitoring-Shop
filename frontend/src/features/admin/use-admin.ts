import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage, getToken } from "@/lib/api";
import type { AdminCategoryRow, AdminProductRow, AdminTargetRow, AdminUserRow, Role } from "@/types/api";

export const adminKeys = {
  users: ["admin", "users"] as const,
  categories: ["admin", "categories"] as const,
  products: ["admin", "products"] as const,
  targets: ["admin", "targets"] as const,
};

/* ------------------------------------------------------------------------------------
   Queries
   ------------------------------------------------------------------------------------ */

export function useAdminUsers() {
  return useQuery({ queryKey: adminKeys.users, queryFn: () => api.get<AdminUserRow[]>("/admin/users") });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: adminKeys.categories,
    queryFn: () => api.get<AdminCategoryRow[]>("/admin/categories"),
  });
}

export function useAdminProducts() {
  return useQuery({
    queryKey: adminKeys.products,
    queryFn: () => api.get<AdminProductRow[]>("/admin/products"),
  });
}

export function useAdminTargets() {
  return useQuery({
    queryKey: adminKeys.targets,
    queryFn: () => api.get<{ targets: AdminTargetRow[] }>("/admin/week/targets").then((r) => r.targets),
  });
}

/* ------------------------------------------------------------------------------------
   Gemeinsames Mutations-Muster: Erfolg -> Toast + Invalidieren, Fehler -> Toast.
   Produkt-/Kategorie-Änderungen betreffen auch alle Wochen-Ansichten (["week"]).
   ------------------------------------------------------------------------------------ */

function useAdminMutation<TVars, TResult = unknown>(options: {
  mutationFn: (vars: TVars) => Promise<TResult>;
  invalidate: readonly (readonly unknown[])[];
  success?: string | ((result: TResult, vars: TVars) => string | undefined);
  errorTitle: string;
  onSuccess?: (result: TResult, vars: TVars) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: options.mutationFn,
    onSuccess: (result, vars) => {
      for (const key of options.invalidate) void queryClient.invalidateQueries({ queryKey: key });
      const msg = typeof options.success === "function" ? options.success(result, vars) : options.success;
      if (msg) toast.success(msg);
      options.onSuccess?.(result, vars);
    },
    onError: (err) => toast.error(options.errorTitle, { description: errorMessage(err) }),
  });
}

/* ---------- Benutzer ---------- */

export interface CreateUserVars {
  username: string;
  displayName: string;
  password: string;
  role: Role;
}

export function useCreateUser(onDone?: () => void) {
  return useAdminMutation<CreateUserVars, { id: number }>({
    mutationFn: (v) => api.post<{ id: number }>("/admin/users", v),
    invalidate: [adminKeys.users, ["week"]],
    success: (_r, v) => `${v.displayName} angelegt.`,
    errorTitle: "Benutzer konnte nicht angelegt werden",
    onSuccess: onDone,
  });
}

export function useApproveUser() {
  return useAdminMutation<AdminUserRow>({
    mutationFn: (u) => api.post(`/admin/users/${u.id}/approve`),
    invalidate: [adminKeys.users, ["week"]],
    success: (_r, u) => `${u.display_name} freigeschaltet.`,
    errorTitle: "Freischalten fehlgeschlagen",
  });
}

export function useDeleteUser() {
  return useAdminMutation<{ user: AdminUserRow; reason: "reject" | "remove" }>({
    mutationFn: ({ user }) => api.del(`/admin/users/${user.id}`),
    invalidate: [adminKeys.users, ["week"]],
    success: (_r, { user, reason }) =>
      reason === "reject"
        ? `Registrierung von ${user.display_name} abgelehnt.`
        : `${user.display_name} gelöscht.`,
    errorTitle: "Löschen fehlgeschlagen",
  });
}

export interface PatchUserVars {
  user: AdminUserRow;
  displayName?: string;
  role?: Role;
  active?: 0 | 1;
}

export function usePatchUser(onDone?: () => void) {
  return useAdminMutation<PatchUserVars>({
    mutationFn: ({ user, ...patch }) => api.patch(`/admin/users/${user.id}`, patch),
    invalidate: [adminKeys.users, ["week"]],
    success: (_r, v) => {
      if (v.active === 0) return `${v.user.display_name} deaktiviert.`;
      if (v.active === 1) return `${v.user.display_name} aktiviert.`;
      return "Gespeichert.";
    },
    errorTitle: "Änderung fehlgeschlagen",
    onSuccess: onDone,
  });
}

export function useResetPassword(onDone?: () => void) {
  return useAdminMutation<{ user: AdminUserRow; newPassword: string }>({
    mutationFn: ({ user, newPassword }) =>
      api.post(`/admin/users/${user.id}/reset-password`, { newPassword }),
    invalidate: [],
    success: (_r, v) => `Passwort von ${v.user.display_name} zurückgesetzt.`,
    errorTitle: "Passwort konnte nicht zurückgesetzt werden",
    onSuccess: onDone,
  });
}

/* ---------- Kategorien ---------- */

export function useCreateCategory(onDone?: () => void) {
  return useAdminMutation<{ name: string }>({
    mutationFn: (v) => api.post("/admin/categories", v),
    invalidate: [adminKeys.categories],
    success: (_r, v) => `Kategorie „${v.name}“ angelegt.`,
    errorTitle: "Kategorie konnte nicht angelegt werden",
    onSuccess: onDone,
  });
}

export function useRenameCategory(onDone?: () => void) {
  return useAdminMutation<{ category: AdminCategoryRow; name: string }>({
    mutationFn: ({ category, name }) => api.patch(`/admin/categories/${category.id}`, { name }),
    invalidate: [adminKeys.categories, adminKeys.products, adminKeys.targets, ["week"]],
    success: "Kategorie umbenannt.",
    errorTitle: "Umbenennen fehlgeschlagen",
    onSuccess: onDone,
  });
}

export function useDeleteCategory() {
  return useAdminMutation<AdminCategoryRow>({
    mutationFn: (c) => api.del(`/admin/categories/${c.id}`),
    invalidate: [adminKeys.categories],
    success: (_r, c) => `Kategorie „${c.name}“ gelöscht.`,
    errorTitle: "Löschen fehlgeschlagen",
  });
}

/* ---------- Produkte ---------- */

export function useCreateProduct(onDone?: () => void) {
  return useAdminMutation<{ name: string; groupName: string }>({
    mutationFn: (v) => api.post("/admin/products", v),
    invalidate: [adminKeys.products, adminKeys.targets, ["week"]],
    success: (_r, v) => `„${v.name}“ angelegt.`,
    errorTitle: "Produkt konnte nicht angelegt werden",
    onSuccess: onDone,
  });
}

export interface PatchProductVars {
  product: AdminProductRow;
  name?: string;
  groupName?: string;
  active?: 0 | 1;
}

export function usePatchProduct(onDone?: () => void) {
  return useAdminMutation<PatchProductVars>({
    mutationFn: ({ product, ...patch }) => api.patch(`/admin/products/${product.id}`, patch),
    invalidate: [adminKeys.products, adminKeys.targets, ["week"]],
    success: (_r, v) => {
      if (v.active === 0) return `„${v.product.name}“ deaktiviert.`;
      if (v.active === 1) return `„${v.product.name}“ aktiviert.`;
      return "Gespeichert.";
    },
    errorTitle: "Änderung fehlgeschlagen",
    onSuccess: onDone,
  });
}

export function useDeleteProduct() {
  return useAdminMutation<AdminProductRow, { ok: boolean; deactivatedInstead: boolean }>({
    mutationFn: (p) => api.del<{ ok: boolean; deactivatedInstead: boolean }>(`/admin/products/${p.id}`),
    invalidate: [adminKeys.products, adminKeys.targets, ["week"]],
    success: (r, p) =>
      r.deactivatedInstead
        ? `„${p.name}“ hat schon erfasste Absätze und wurde deaktiviert statt gelöscht.`
        : `„${p.name}“ gelöscht.`,
    errorTitle: "Löschen fehlgeschlagen",
  });
}

/* ---------- Wochenziele ---------- */

export interface SetTargetVars {
  productId: number;
  targetQty: number;
  customerRateGoal: number;
}

/** Only acknowledged global targets enter the cache; the page owns unsaved drafts. */
export function useSetTarget() {
  const queryClient = useQueryClient();
  const token = getToken();
  return useMutation({
    mutationKey: ["admin", "targets", "set"],
    scope: { id: "admin-global-targets" },
    retry: false,
    mutationFn: (v: SetTargetVars) => {
      if (!token || getToken() !== token)
        throw new Error("Die Sitzung hat sich geändert. Bitte erneut anmelden.");
      return api.put("/admin/week/targets", v);
    },
    onMutate: () => queryClient.cancelQueries({ queryKey: adminKeys.targets }),
    onSuccess: (_result, v) => {
      if (getToken() !== token) return;
      queryClient.setQueryData<AdminTargetRow[]>(adminKeys.targets, (prev) =>
        prev?.map((t) =>
          t.productId === v.productId
            ? { ...t, targetQty: v.targetQty, customerRateGoal: v.customerRateGoal }
            : t
        )
      );
    },
    onError: (err) => {
      toast.error("Ziel konnte nicht gespeichert werden", { description: errorMessage(err) });
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: ["admin", "targets", "set"] }) <= 1) {
        void queryClient.invalidateQueries({ queryKey: adminKeys.targets });
        void queryClient.invalidateQueries({ queryKey: ["week"] });
      }
    },
  });
}
