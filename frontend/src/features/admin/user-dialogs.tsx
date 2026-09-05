import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorMessage } from "@/lib/api";
import { Spinner } from "@/components/ui/spinner";
import { PasswordInput } from "@/components/shared/password-input";
import type { AdminUserRow, Role } from "@/types/api";
import { useCreateUser, usePatchUser, useResetPassword } from "./use-admin";

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", employee: "Mitarbeiter" };

/* ------------------------------------------------------------------------------------
   Mitarbeiter anlegen
   ------------------------------------------------------------------------------------ */

const createSchema = z.object({
  displayName: z.string().trim().min(1, "Bitte einen Namen eingeben."),
  username: z
    .string()
    .trim()
    .min(2, "Mindestens 2 Zeichen.")
    .regex(/^[a-zA-Z0-9._-]+$/, "Nur Buchstaben, Zahlen, Punkt, Bindestrich, Unterstrich."),
  password: z.string().min(4, "Mindestens 4 Zeichen."),
  role: z.enum(["employee", "admin"]),
});
type CreateValues = z.infer<typeof createSchema>;

interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateUserDialog({ open, onOpenChange }: CreateUserDialogProps) {
  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { displayName: "", username: "", password: "", role: "employee" },
  });
  useEffect(() => {
    if (!open) form.reset();
  }, [open, form]);

  const create = useCreateUser(() => onOpenChange(false));

  // Benutzername aus dem Namen vorschlagen, solange er nicht selbst angefasst wurde.
  function suggestUsername(name: string) {
    if (form.getFieldState("username").isDirty) return;
    const slug = name
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, ".")
      .replace(/^\.+|\.+$/g, "");
    form.setValue("username", slug, { shouldDirty: false });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!create.isPending) onOpenChange(next);
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
        showCloseButton={!create.isPending}
      >
        <form onSubmit={form.handleSubmit((v) => create.mutate(v))} noValidate>
          <DialogHeader>
            <DialogTitle>Mitarbeiter anlegen</DialogTitle>
            <DialogDescription>
              Das Konto ist sofort aktiv. Bitte Benutzername und Passwort mitteilen.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-6">
            <Controller
              control={form.control}
              name="displayName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="cu-name">Name</FieldLabel>
                  <Input
                    id="cu-name"
                    autoComplete="off"
                    placeholder="Vor- und Nachname"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                    onChange={(e) => {
                      field.onChange(e);
                      suggestUsername(e.target.value);
                    }}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="username"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="cu-username">Benutzername (Login)</FieldLabel>
                  <Input
                    id="cu-username"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="password"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="cu-password">Startpasswort</FieldLabel>
                  <PasswordInput
                    id="cu-password"
                    autoComplete="new-password"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldDescription>
                    Mindestens 4 Zeichen. Kann später vom Mitarbeiter geändert werden.
                  </FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="role"
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="cu-role">Rolle</FieldLabel>
                  <RoleSelect id="cu-role" value={field.value} onChange={field.onChange} />
                  <FieldDescription>
                    {field.value === "admin"
                      ? "Admins verwalten alle Teamdaten, Benutzer und globale Ziele."
                      : "Mitarbeiter erfassen eigene Absätze und sehen den Teamstand."}
                  </FieldDescription>
                </Field>
              )}
            />
          </FieldGroup>
          {create.isError && (
            <p className="mb-4 text-sm text-destructive" role="alert">
              {errorMessage(create.error)} Deine Eingaben bleiben erhalten.
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={create.isPending}
              onClick={() => onOpenChange(false)}
            >
              Abbrechen
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Anlegen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------------------------
   Benutzer bearbeiten (Name, Rolle)
   ------------------------------------------------------------------------------------ */

const editSchema = z.object({
  displayName: z.string().trim().min(1, "Bitte einen Namen eingeben."),
  role: z.enum(["employee", "admin"]),
});
type EditValues = z.infer<typeof editSchema>;

interface EditUserDialogProps {
  user: AdminUserRow | null;
  onClose: () => void;
  /** Rolle darf nicht auf Mitarbeiter gesetzt werden (letzter Admin). */
  lockRole?: boolean;
}

export function EditUserDialog({ user, onClose, lockRole }: EditUserDialogProps) {
  const form = useForm<EditValues>({
    resolver: zodResolver(editSchema),
    defaultValues: { displayName: user?.display_name ?? "", role: user?.role ?? "employee" },
  });
  useEffect(() => {
    if (!user) {
      form.reset({ displayName: "", role: "employee" });
      return;
    }
    if (form.formState.isDirty) return;
    if (user) form.reset({ displayName: user.display_name, role: user.role });
  }, [user, form]);

  const patch = usePatchUser(onClose);

  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && !patch.isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" showCloseButton={!patch.isPending}>
        <form
          onSubmit={form.handleSubmit((v) => {
            if (!user) return;
            patch.mutate({ user, displayName: v.displayName, role: v.role });
          })}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>Benutzer bearbeiten</DialogTitle>
            <DialogDescription>
              {user?.display_name} · @{user?.username}
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-6">
            <Controller
              control={form.control}
              name="displayName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="eu-name">Name</FieldLabel>
                  <Input id="eu-name" aria-invalid={fieldState.invalid || undefined} {...field} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="role"
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="eu-role">Rolle</FieldLabel>
                  <RoleSelect
                    id="eu-role"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={lockRole}
                  />
                  <FieldDescription>
                    {field.value === "admin"
                      ? `${user?.display_name} erhält Zugriff auf alle Teamdaten, Benutzer und globalen Ziele.`
                      : `${user?.display_name} kann eigene Absätze erfassen und den Teamstand sehen. Kein Zugriff auf die Administration.`}
                  </FieldDescription>
                  {lockRole && (
                    <FieldDescription>
                      Der letzte aktive Admin kann nicht zum Mitarbeiter werden.
                    </FieldDescription>
                  )}
                </Field>
              )}
            />
          </FieldGroup>
          {patch.isError && (
            <p className="mb-4 text-sm text-destructive" role="alert">
              {errorMessage(patch.error)} Deine Eingaben bleiben erhalten.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={patch.isPending} onClick={onClose}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={patch.isPending}>
              {patch.isPending && <Spinner data-icon="inline-start" />}
              Speichern
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------------------------
   Passwort zurücksetzen
   ------------------------------------------------------------------------------------ */

const resetSchema = z.object({ newPassword: z.string().min(4, "Mindestens 4 Zeichen.") });
type ResetValues = z.infer<typeof resetSchema>;

interface ResetPasswordDialogProps {
  user: AdminUserRow | null;
  onClose: () => void;
}

export function ResetPasswordDialog({ user, onClose }: ResetPasswordDialogProps) {
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { newPassword: "" },
  });
  useEffect(() => {
    if (!user) form.reset();
  }, [user, form]);

  const reset = useResetPassword(onClose);

  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && !reset.isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" showCloseButton={!reset.isPending}>
        <form
          onSubmit={form.handleSubmit((v) => {
            if (!user) return;
            reset.mutate({ user, newPassword: v.newPassword });
          })}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>Passwort zurücksetzen</DialogTitle>
            <DialogDescription>
              Neues Passwort für <span className="font-medium text-foreground">{user?.display_name}</span>.
              Bitte dem Mitarbeiter persönlich mitteilen.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-6">
            <Controller
              control={form.control}
              name="newPassword"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="rp-password">Neues Passwort</FieldLabel>
                  <PasswordInput
                    id="rp-password"
                    autoComplete="new-password"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>
          {reset.isError && (
            <p className="mb-4 text-sm text-destructive" role="alert">
              {errorMessage(reset.error)} Deine Eingaben bleiben erhalten.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={reset.isPending} onClick={onClose}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={reset.isPending}>
              {reset.isPending && <Spinner data-icon="inline-start" />}
              Passwort setzen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------------------------
   Rolle wählen
   ------------------------------------------------------------------------------------ */

function RoleSelect({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: Role;
  onChange: (v: Role) => void;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as Role)} disabled={disabled}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {(["employee", "admin"] as Role[]).map((r) => (
          <SelectItem key={r} value={r}>
            {ROLE_LABEL[r]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
