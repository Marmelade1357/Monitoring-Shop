import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { PasswordInput } from "@/components/shared/password-input";
import { api, errorMessage } from "@/lib/api";

const schema = z
  .object({
    currentPassword: z.string().min(1, "Bitte aktuelles Passwort eingeben."),
    newPassword: z.string().min(4, "Mindestens 4 Zeichen."),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    message: "Passwörter stimmen nicht überein.",
    path: ["confirm"],
  });

type Values = z.infer<typeof schema>;

interface ChangePasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChangePasswordDialog({ open, onOpenChange }: ChangePasswordDialogProps) {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "" },
  });

  useEffect(() => {
    if (!open) form.reset();
  }, [open, form]);

  const mutation = useMutation({
    mutationFn: (v: Values) =>
      api.post("/auth/change-password", { currentPassword: v.currentPassword, newPassword: v.newPassword }),
    onSuccess: () => {
      toast.success("Passwort geändert.");
      onOpenChange(false);
    },
    onError: (err) => {
      form.setError("root", {
        message: errorMessage(err, "Passwort konnte nicht geändert werden."),
      });
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) onOpenChange(next);
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
        showCloseButton={!mutation.isPending}
      >
        <form onSubmit={form.handleSubmit((v) => mutation.mutate(v))} noValidate>
          <DialogHeader>
            <DialogTitle>Passwort ändern</DialogTitle>
            <DialogDescription>Mindestens 4 Zeichen. Danach bleibst du angemeldet.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="py-6">
            <Controller
              control={form.control}
              name="currentPassword"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="pw-current">Aktuelles Passwort</FieldLabel>
                  <PasswordInput
                    id="pw-current"
                    aria-describedby={fieldState.invalid ? "pw-current-error" : undefined}
                    autoComplete="current-password"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError id="pw-current-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="newPassword"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="pw-new">Neues Passwort</FieldLabel>
                  <PasswordInput
                    id="pw-new"
                    aria-describedby={fieldState.invalid ? "pw-new-error" : undefined}
                    autoComplete="new-password"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError id="pw-new-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="confirm"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="pw-confirm">Neues Passwort wiederholen</FieldLabel>
                  <PasswordInput
                    id="pw-confirm"
                    aria-describedby={fieldState.invalid ? "pw-confirm-error" : undefined}
                    autoComplete="new-password"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError id="pw-confirm-error" errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>
          {form.formState.errors.root?.message && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {form.formState.errors.root.message} Deine Eingaben bleiben erhalten.
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Abbrechen
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Spinner data-icon="inline-start" />}
              {mutation.isPending ? "Wird gespeichert…" : "Passwort speichern"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
