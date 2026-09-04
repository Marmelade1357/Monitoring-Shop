import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { CheckIcon, MoreHorizontalIcon, PencilIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { cn } from "cn";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ComputedHint } from "@/components/shared/computed-hint";
import { ErrorState, TableSkeleton } from "@/components/shared/states";
import type { AdminCategoryRow, AdminProductRow } from "@/types/api";
import { ProductDialog } from "./product-dialog";
import {
  useAdminCategories,
  useAdminProducts,
  useCreateCategory,
  useDeleteCategory,
  useDeleteProduct,
  usePatchProduct,
  useRenameCategory,
} from "./use-admin";

export default function ProductsTab() {
  const categories = useAdminCategories();
  const products = useAdminProducts();

  if (categories.isPending || products.isPending) return <TableSkeleton rows={8} cols={3} />;
  if (categories.isError) return <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />;
  if (products.isError) return <ErrorState error={products.error} onRetry={() => void products.refetch()} />;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(300px,380px)_1fr] lg:items-start">
      <CategoriesCard categories={categories.data} products={products.data} />
      <ProductsCard categories={categories.data} products={products.data} />
    </div>
  );
}

/* ------------------------------------------------------------------------------------
   Kategorien
   ------------------------------------------------------------------------------------ */

function CategoriesCard({ categories, products }: { categories: AdminCategoryRow[]; products: AdminProductRow[] }) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<AdminCategoryRow | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminCategoryRow | null>(null);
  const [deleteLabel, setDeleteLabel] = useState("");

  const create = useCreateCategory(() => {
    setAdding(false);
    setNewName("");
  });
  const rename = useRenameCategory(() => setRenaming(null));
  const remove = useDeleteCategory();

  const countOf = (c: AdminCategoryRow) => products.filter((p) => p.group_name === c.name).length;

  function submitNew(e: FormEvent) {
    e.preventDefault();
    if (newName.trim()) create.mutate({ name: newName.trim() });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Kategorien</CardTitle>
        <CardDescription>Gruppieren die Produkte in allen Ansichten. Löschen geht nur, wenn sie leer sind.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {categories.length === 0 && !adding && (
          <p className="text-sm text-muted-foreground">Noch keine Kategorien angelegt.</p>
        )}
        <ul className="divide-y rounded-lg border">
          {categories.map((c) => {
            const count = countOf(c);
            const isRenaming = renaming?.id === c.id;
            return (
              <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                {isRenaming ? (
                  <InlineRename
                    initial={c.name}
                    pending={rename.isPending}
                    onCancel={() => setRenaming(null)}
                    onSave={(name) => (name !== c.name ? rename.mutate({ category: c, name }) : setRenaming(null))}
                  />
                ) : (
                  <>
                    <span className="min-w-0 flex-1 text-sm font-medium leading-snug">
                      {c.name}
                      <span className="ml-1.5 text-xs font-normal text-muted-foreground tabular-nums">
                        {count}
                      </span>
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${c.name} umbenennen`}
                      onClick={() => setRenaming(c)}
                    >
                      <PencilIcon />
                    </Button>
                    {count > 0 ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span>
                            <Button variant="ghost" size="icon-sm" disabled aria-label={`${c.name} löschen`}>
                              <Trash2Icon />
                            </Button>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>Erst alle Produkte verschieben oder löschen.</TooltipContent>
                      </Tooltip>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive hover:text-destructive"
                        aria-label={`${c.name} löschen`}
                        onClick={() => {
                          setDeleteLabel(c.name);
                          setConfirmDelete(c);
                        }}
                      >
                        <Trash2Icon />
                      </Button>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>

        {adding ? (
          <form onSubmit={submitNew} className="flex items-center gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Name der Kategorie"
              aria-label="Name der neuen Kategorie"
              // eslint-disable-next-line jsx-a11y/no-autofocus -- bewusst: Feld erscheint erst auf Klick
              autoFocus
              onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
            />
            <Button type="submit" size="sm" disabled={create.isPending || !newName.trim()}>
              Anlegen
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Abbrechen
            </Button>
          </form>
        ) : (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            <PlusIcon data-icon="inline-start" />
            Kategorie anlegen
          </Button>
        )}
      </CardContent>

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kategorie löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{deleteLabel}“ wird entfernt. Die Kategorie enthält keine Produkte.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (confirmDelete) remove.mutate(confirmDelete);
                setConfirmDelete(null);
              }}
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function InlineRename({
  initial,
  pending,
  onSave,
  onCancel,
}: {
  initial: string;
  pending: boolean;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (value.trim()) onSave(value.trim());
    } else if (e.key === "Escape") {
      onCancel();
    }
  }
  return (
    <>
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        aria-label="Neuer Name"
        className="h-8"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- Feld ersetzt den angeklickten Namen
        autoFocus
      />
      <Button size="icon-sm" aria-label="Speichern" disabled={pending || !value.trim()} onClick={() => onSave(value.trim())}>
        <CheckIcon />
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label="Abbrechen" onClick={onCancel}>
        <XIcon />
      </Button>
    </>
  );
}

/* ------------------------------------------------------------------------------------
   Produkte
   ------------------------------------------------------------------------------------ */

function ProductsCard({ categories, products }: { categories: AdminCategoryRow[]; products: AdminProductRow[] }) {
  const [dialog, setDialog] = useState<AdminProductRow | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminProductRow | null>(null);
  const [deleteLabel, setDeleteLabel] = useState("");
  const patch = usePatchProduct();
  const remove = useDeleteProduct();

  const groups = useMemo(() => {
    const result: { name: string; items: AdminProductRow[] }[] = [];
    for (const c of categories) {
      const items = products.filter((p) => p.group_name === c.name);
      if (items.length > 0) result.push({ name: c.name, items });
    }
    const unassigned = products.filter((p) => !categories.some((c) => c.name === p.group_name));
    if (unassigned.length > 0) result.push({ name: "Ohne Kategorie", items: unassigned });
    return result;
  }, [categories, products]);

  const inactiveCount = products.filter((p) => !p.active).length;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="space-y-1.5">
          <CardTitle>Produkte</CardTitle>
          <CardDescription>
            {products.length} {products.length === 1 ? "Produkt" : "Produkte"}
            {inactiveCount > 0 && `, davon ${inactiveCount} deaktiviert`}. Deaktivierte bleiben in der Historie,
            werden aber nicht mehr erfasst.
          </CardDescription>
        </div>
        <Button size="sm" onClick={() => setDialog("new")} disabled={categories.length === 0}>
          <PlusIcon data-icon="inline-start" />
          Produkt anlegen
        </Button>
      </CardHeader>
      <CardContent>
        {categories.length === 0 ? (
          <p className="text-sm text-muted-foreground">Lege zuerst eine Kategorie an, bevor du Produkte hinzufügst.</p>
        ) : products.length === 0 ? (
          <p className="text-sm text-muted-foreground">Noch keine Produkte angelegt.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <caption className="sr-only">Produkte je Kategorie mit Status</caption>
              <thead>
                <tr className="[&>th]:border-b [&>th]:bg-muted/40 [&>th]:px-3 [&>th]:py-2 [&>th]:text-xs [&>th]:font-medium [&>th]:text-muted-foreground">
                  <th scope="col" className="text-left">
                    Produkt
                  </th>
                  <th scope="col" className="w-24 text-center">
                    Aktiv
                  </th>
                  <th scope="col" className="w-12">
                    <span className="sr-only">Aktionen</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <GroupRows key={g.name} name={g.name}>
                    {g.items.map((p) => (
                      <tr
                        key={p.id}
                        className={cn(
                          "transition-colors hover:bg-muted/30 [&>td]:border-b [&>td]:px-3 [&>td]:py-1.5",
                          !p.active && "text-muted-foreground"
                        )}
                      >
                        <td>
                          <span className="flex items-center gap-1.5">
                            <span className={cn("truncate font-medium", !p.active && "line-through decoration-muted-foreground/50")}>
                              {p.name}
                            </span>
                            {p.computed_from_keys && <ComputedHint />}
                          </span>
                        </td>
                        <td className="text-center">
                          <Switch
                            checked={!!p.active}
                            onCheckedChange={(checked) => patch.mutate({ product: p, active: checked ? 1 : 0 })}
                            aria-label={`${p.name} ${p.active ? "deaktivieren" : "aktivieren"}`}
                          />
                        </td>
                        <td className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`Aktionen für ${p.name}`}>
                                <MoreHorizontalIcon />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => setDialog(p)}>
                                <PencilIcon />
                                Bearbeiten
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => {
                                  setDeleteLabel(p.name);
                                  setConfirmDelete(p);
                                }}
                              >
                                <Trash2Icon />
                                Löschen
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))}
                  </GroupRows>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <ProductDialog target={dialog} categories={categories} onClose={() => setDialog(null)} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>„{deleteLabel}“ löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Wurden zu diesem Produkt schon Absätze erfasst, wird es stattdessen nur deaktiviert - die Historie und
              alle Team-Summen bleiben unverändert. Ohne Historie wird es endgültig entfernt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (confirmDelete) remove.mutate(confirmDelete);
                setConfirmDelete(null);
              }}
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function GroupRows({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <>
      <tr className="bg-muted/40">
        <td colSpan={3} className="border-b px-3 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {name}
        </td>
      </tr>
      {children}
    </>
  );
}
