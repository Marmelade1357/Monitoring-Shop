import { useMemo, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { SearchIcon, UsersIcon } from "lucide-react";
import { cn } from "cn";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useSocket } from "@/hooks/use-socket";

/** Kontaktliste: Team oben angepinnt, danach alphabetisch, mit Suche. */
export function ContactList({ className }: { className?: string }) {
  const { contacts, teamUnread, onlineUserIds } = useSocket();
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = [...contacts].sort((a, b) => a.displayName.localeCompare(b.displayName, "de"));
    if (!needle) return list;
    return list.filter(
      (c) => c.displayName.toLowerCase().includes(needle) || c.username.toLowerCase().includes(needle)
    );
  }, [contacts, q]);

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="border-b p-4">
        <h2 className="mb-4 font-semibold">Gespräche</h2>
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            placeholder="Kontakt suchen"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Kontakt suchen"
          />
        </InputGroup>
      </div>

      <nav aria-label="Konversationen" className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
        <ContactLink
          to="/chat/team"
          name="Team-Chat"
          unread={teamUnread}
          icon={<UsersIcon className="size-4 text-primary" aria-hidden="true" />}
        />
        <p className="px-3 pb-2 pt-5 text-xs font-medium text-muted-foreground">
          Direktnachrichten · {filtered.length}
        </p>
        {filtered.map((c) => (
          <ContactLink
            key={c.id}
            to={`/chat/dm/${c.id}`}
            name={c.displayName}
            unread={c.unreadCount}
            online={onlineUserIds.has(c.id)}
          />
        ))}
        {filtered.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            {q.trim() ? "Kein Kontakt passt zur Suche." : "Keine weiteren Nutzer."}
          </p>
        )}
      </nav>
    </div>
  );
}

function ContactLink({
  to,
  name,
  unread,
  online,
  icon,
}: {
  to: string;
  name: string;
  unread: number;
  online?: boolean;
  icon?: ReactNode;
}) {
  const badge = unread > 0 ? (unread > 99 ? "99+" : String(unread)) : null;
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "flex min-h-14 items-center gap-3 rounded-lg px-3 py-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50",
          isActive ? "bg-primary/10 text-foreground" : "hover:bg-muted/70"
        )
      }
    >
      {icon ? (
        <span className="flex size-8 items-center justify-center rounded-full bg-primary/15">{icon}</span>
      ) : (
        <UserAvatar name={name} size="md" online={online} />
      )}
      <span className="min-w-0 flex-1 break-words font-medium">{name}</span>
      {badge && (
        <span
          aria-label={`${unread} ungelesene Nachrichten`}
          className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground tabular-nums"
        >
          {badge}
        </span>
      )}
    </NavLink>
  );
}
