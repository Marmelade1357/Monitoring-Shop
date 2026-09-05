import { useMemo, useState } from "react";
import {
  CheckIcon,
  KeyRoundIcon,
  MoreHorizontalIcon,
  PencilIcon,
  SearchIcon,
  Trash2Icon,
  UserCheckIcon,
  UserPlusIcon,
  UserRoundXIcon,
  UserXIcon,
} from "lucide-react";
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useAuth } from "@/hooks/use-auth";
import { useSocket } from "@/hooks/use-socket";
import { formatDate } from "@/lib/format";
import type { AdminUserRow } from "@/types/api";
import { CreateUserDialog, EditUserDialog, ResetPasswordDialog } from "./user-dialogs";
import { useAdminUsers, useApproveUser, useDeleteUser, usePatchUser } from "./use-admin";

type Confirm = { user: AdminUserRow; kind: "reject" | "remove" | "deactivate" | "activate" } | null;

export default function UsersTab() {
  const users = useAdminUsers();
  const { user: me } = useAuth();
  const { onlineUserIds } = useSocket();
  const approve = useApproveUser();
  const remove = useDeleteUser();
  const patch = usePatchUser();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<AdminUserRow | null>(null);
  const [resetUser, setResetUser] = useState<AdminUserRow | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const all = useMemo(() => users.data ?? [], [users.data]);
  const pending = all.filter((u) => u.pending_approval);
  const activeAdmins = all.filter((u) => u.role === "admin" && u.active && !u.pending_approval).length;

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all
      .filter((u) => !u.pending_approval)
      .filter((u) => statusFilter === "all" || (statusFilter === "active" ? !!u.active : !u.active))
      .filter((u) => !q || u.display_name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
      .sort((a, b) => {
        // Aktive zuerst, dann Admins, dann alphabetisch
        if (a.active !== b.active) return b.active - a.active;
        if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
        return a.display_name.localeCompare(b.display_name, "de");
      });
  }, [all, search, statusFilter]);

  /** Ist dieser Nutzer der letzte aktive Admin? Dann darf er weder raus noch degradiert werden. */
  const isLastAdmin = (u: AdminUserRow) => u.role === "admin" && !!u.active && activeAdmins <= 1;

  function confirmAction() {
    if (!confirm) return;
    if (confirm.kind === "activate" || confirm.kind === "deactivate")
      patch.mutate({ user: confirm.user, active: confirm.kind === "activate" ? 1 : 0 });
    else remove.mutate({ user: confirm.user, reason: confirm.kind });
    setConfirm(null);
  }

  if (users.isPending) return <TableSkeleton rows={6} cols={5} />;
  if (users.isError && !users.data)
    return <ErrorState error={users.error} onRetry={() => void users.refetch()} />;

  return (
    <div className="page-stack">
      {users.isError && <ErrorState error={users.error} onRetry={() => void users.refetch()} />}
      {pending.length > 0 && (
        <Alert className="border-primary/30 bg-primary/5">
          <UserCheckIcon className="text-primary" />
          <AlertTitle>
            {pending.length === 1
              ? "Eine neue Registrierung wartet"
              : `${pending.length} neue Registrierungen warten`}
          </AlertTitle>
          <AlertDescription>
            <p>Erst nach der Freischaltung kann sich die Person anmelden.</p>
            <ul className="mt-2 divide-y rounded-lg border bg-card">
              {pending.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <UserAvatar name={u.display_name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-foreground">{u.display_name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      @{u.username} · registriert am {formatDate(u.created_at.slice(0, 10))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => approve.mutate(u)} disabled={approve.isPending}>
                      <CheckIcon data-icon="inline-start" />
                      Freischalten
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirm({ user: u, kind: "reject" })}
                    >
                      Ablehnen
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="w-full sm:w-72">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            placeholder="Name oder Benutzername suchen"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Benutzer suchen"
          />
        </InputGroup>
        <Button className="ml-auto" onClick={() => setCreateOpen(true)}>
          <UserPlusIcon data-icon="inline-start" />
          Mitarbeiter anlegen
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2" aria-label="Benutzerstatus filtern">
        {(["all", "active", "inactive"] as const).map((status) => (
          <Button
            key={status}
            variant={statusFilter === status ? "secondary" : "ghost"}
            aria-pressed={statusFilter === status}
            onClick={() => setStatusFilter(status)}
          >
            {status === "all" ? "Alle Konten" : status === "active" ? "Aktiv" : "Deaktiviert"}{" "}
            <span className="tabular-nums">
              {
                all.filter(
                  (u) =>
                    !u.pending_approval &&
                    (status === "all" || (status === "active" ? !!u.active : !u.active))
                ).length
              }
            </span>
          </Button>
        ))}
        <span className="ml-auto text-sm text-muted-foreground" role="status">
          {rows.length} Treffer
        </span>
        {(search || statusFilter !== "all") && (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
            }}
          >
            Filter zurücksetzen
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={search ? "Keine Treffer" : "Noch keine Benutzer"}
          description={search ? `Kein Benutzer passt zu „${search}“.` : "Lege den ersten Mitarbeiter an."}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Benutzer</TableHead>
                <TableHead className="hidden md:table-cell">Benutzername</TableHead>
                <TableHead>Rolle</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Angelegt</TableHead>
                <TableHead className="w-12 pr-3 text-right">
                  <span className="sr-only">Aktionen</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((u) => {
                const isMe = u.id === me?.id;
                const lastAdmin = isLastAdmin(u);
                return (
                  <TableRow key={u.id} className={cn(!u.active && "text-muted-foreground")}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          name={u.display_name}
                          size="md"
                          online={u.active ? onlineUserIds.has(u.id) : undefined}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {u.display_name}
                            {isMe && (
                              <span className="ml-1.5 text-xs font-normal text-muted-foreground">(du)</span>
                            )}
                          </div>
                          <div className="truncate text-xs text-muted-foreground md:hidden">
                            @{u.username}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs text-muted-foreground md:table-cell">
                      @{u.username}
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.role === "admin" ? "default" : "secondary"}>
                        {u.role === "admin" ? "Admin" : "Mitarbeiter"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {u.active ? (
                        <Badge variant="outline" className="border-success/30 bg-success/10 text-success">
                          Aktiv
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          Deaktiviert
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground tabular-nums lg:table-cell">
                      {formatDate(u.created_at.slice(0, 10))}
                    </TableCell>
                    <TableCell className="pr-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Aktionen für ${u.display_name}`}
                          >
                            <MoreHorizontalIcon />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem onSelect={() => setEditUser(u)}>
                            <PencilIcon />
                            Bearbeiten
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setResetUser(u)}>
                            <KeyRoundIcon />
                            Passwort zurücksetzen
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {u.active ? (
                            <GuardedItem
                              disabledReason={
                                isMe
                                  ? "Du kannst dein eigenes Konto nicht deaktivieren."
                                  : lastAdmin
                                    ? "Es muss mindestens ein aktiver Admin bleiben."
                                    : null
                              }
                              onSelect={() => setConfirm({ user: u, kind: "deactivate" })}
                            >
                              <UserXIcon />
                              Deaktivieren
                            </GuardedItem>
                          ) : (
                            <DropdownMenuItem onSelect={() => setConfirm({ user: u, kind: "activate" })}>
                              <UserCheckIcon />
                              Aktivieren
                            </DropdownMenuItem>
                          )}
                          <GuardedItem
                            variant="destructive"
                            disabledReason={
                              isMe
                                ? "Du kannst dein eigenes Konto nicht löschen."
                                : lastAdmin
                                  ? "Es muss mindestens ein aktiver Admin bleiben."
                                  : null
                            }
                            onSelect={() => setConfirm({ user: u, kind: "remove" })}
                          >
                            <Trash2Icon />
                            Löschen
                          </GuardedItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EditUserDialog
        user={editUser}
        onClose={() => setEditUser(null)}
        lockRole={!!editUser && isLastAdmin(editUser)}
      />
      <ResetPasswordDialog user={resetUser} onClose={() => setResetUser(null)} />

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "reject"
                ? "Registrierung ablehnen?"
                : confirm?.kind === "activate"
                  ? "Zugang aktivieren?"
                  : confirm?.kind === "deactivate"
                    ? "Zugang deaktivieren?"
                    : "Zugang löschen?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "activate" || confirm?.kind === "deactivate" ? (
                <>
                  {confirm.user.display_name}{" "}
                  {confirm.kind === "activate"
                    ? "kann sich danach wieder anmelden."
                    : "kann sich danach nicht mehr anmelden. Das Konto kann später wieder aktiviert werden."}{" "}
                  Bereits erfasste Absätze bleiben erhalten.
                </>
              ) : confirm?.kind === "reject" ? (
                <>
                  Die Anfrage von{" "}
                  <span className="font-medium text-foreground">{confirm?.user.display_name}</span> wird
                  verworfen. Die Person kann sich später erneut registrieren.
                </>
              ) : (
                <>
                  <span className="font-medium text-foreground">{confirm?.user.display_name}</span> kann sich
                  danach nicht mehr anmelden. Bereits erfasste Absätze bleiben erhalten und zählen weiterhin
                  in den Team-Summen.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm?.kind === "activate" ? "default" : "destructive"}
              onClick={confirmAction}
            >
              <UserRoundXIcon data-icon="inline-start" />
              {confirm?.kind === "reject"
                ? "Ablehnen"
                : confirm?.kind === "activate"
                  ? "Aktivieren"
                  : confirm?.kind === "deactivate"
                    ? "Deaktivieren"
                    : "Löschen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Menüpunkt, der bei Schutzregeln deaktiviert ist und den Grund als Tooltip zeigt. */
function GuardedItem({
  disabledReason,
  onSelect,
  variant,
  children,
}: {
  disabledReason: string | null;
  onSelect: () => void;
  variant?: "default" | "destructive";
  children: React.ReactNode;
}) {
  if (!disabledReason) {
    return (
      <DropdownMenuItem variant={variant} onSelect={onSelect}>
        {children}
      </DropdownMenuItem>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* span, damit der Tooltip trotz disabled Hover-Events bekommt */}
        <span className="block">
          <DropdownMenuItem variant={variant} disabled>
            {children}
          </DropdownMenuItem>
        </span>
      </TooltipTrigger>
      <TooltipContent side="left">{disabledReason}</TooltipContent>
    </Tooltip>
  );
}
