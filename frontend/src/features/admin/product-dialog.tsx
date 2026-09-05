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
import type { AdminCategoryRow, AdminProductRow } from "@/types/api";
import { useCreateProduct, usePatchProduct } from "./use-admin";

const schema = z.object({
  name: z.string().trim().min(1, "Bitte einen Namen eingeben."),
  groupName: z.string().min(1, "Bitte eine Kategorie wählen."),
});
type Values = z.infer<typeof schema>;

interface ProductDialogProps {
  /** `null` = geschlossen, `"new"` = anlegen, sonst bearbeiten. */
  target: AdminProductRow | "new" | null;
  categories: AdminCategoryRow[];
  onClose: () => void;
}

export function ProductDialog({ target, categories, onClose }: ProductDialogProps) {
  const editing = target !== null && target !== "new" ? target : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", groupName: categories[0]?.name ?? "" },
  });

  useEffect(() => {
    if (target === null) {
      form.reset({ name: "", groupName: "" });
      return;
    }
    if (form.formState.isDirty) return;
    if (target === "new") form.reset({ name: "", groupName: categories[0]?.name ?? "" });
    else if (target) form.reset({ name: target.name, groupName: target.group_name });
  }, [target, categories, form]);

  const create = useCreateProduct(onClose);
  const patch = usePatchProduct(onClose);
  const pending = create.isPending || patch.isPending;

  // Bearbeiten: aktuelle Kategorie anbieten, auch wenn sie nicht (mehr) in der Liste ist.
  const options =
    editing && !categories.some((c) => c.name === editing.group_name)
      ? [{ id: -1, name: editing.group_name || "(ohne Kategorie)", sortOrder: -1 }, ...categories]
      : categories;

  return (
    <Dialog open={target !== null} onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" showCloseButton={!pending}>
        <form
          onSubmit={form.handleSubmit((v) => {
            if (editing) patch.mutate({ product: editing, name: v.name, groupName: v.groupName });
            else create.mutate(v);
          })}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>{editing ? "Produkt bearbeiten" : "Produkt anlegen"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Name und Kategorie ändern. Bereits erfasste Absätze bleiben zugeordnet."
                : "Wochenziel und Kundenrate-Soll setzt du danach unter „Wochenziele“ (starten bei 0)."}
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-6">
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="pd-name">Name</FieldLabel>
                  <Input
                    id="pd-name"
                    autoComplete="off"
                    aria-invalid={fieldState.invalid || undefined}
                    {...field}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="groupName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="pd-group">Kategorie</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      id="pd-group"
                      className="w-full"
                      aria-invalid={fieldState.invalid || undefined}
                    >
                      <SelectValue placeholder="Kategorie wählen" />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((c) => (
                        <SelectItem key={c.id} value={c.name}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!editing && (
                    <FieldDescription>
                      Das Produkt wird am Ende dieser Kategorie einsortiert.
                    </FieldDescription>
                  )}
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>
          {(create.isError || patch.isError) && (
            <p className="mb-4 text-sm text-destructive" role="alert">
              {errorMessage(create.error ?? patch.error)} Deine Eingaben bleiben erhalten.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner data-icon="inline-start" />}
              {editing ? "Speichern" : "Anlegen"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
