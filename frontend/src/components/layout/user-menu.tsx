import { useState } from "react";
import { useTheme } from "next-themes";
import { ChevronsUpDownIcon, KeyRoundIcon, LogOutIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useAuth } from "@/hooks/use-auth";
import { ChangePasswordDialog } from "@/features/auth/change-password-dialog";

const ROLE_LABEL = { admin: "Admin", employee: "Mitarbeiter" } as const;

interface UserMenuProps {
  /** "sidebar" = volle Zeile mit Name (Desktop), "compact" = nur Avatar (Header). */
  variant?: "sidebar" | "compact";
  className?: string;
}

export function UserMenu({ variant = "sidebar", className }: UserMenuProps) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [pwOpen, setPwOpen] = useState(false);
  if (!user) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            "flex w-full items-center gap-2 rounded-md p-1.5 text-left outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring/50 data-open:bg-sidebar-accent",
            variant === "compact" ? "w-auto p-0.5" : "min-h-12 group-data-[collapsible=icon]:justify-center",
            className
          )}
          aria-label={`Konto von ${user.displayName}`}
        >
          <UserAvatar name={user.displayName} />
          {variant === "sidebar" && (
            <>
              <span className="flex min-w-0 flex-1 flex-col leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate text-sm font-medium">{user.displayName}</span>
                <span className="truncate text-xs text-muted-foreground">{ROLE_LABEL[user.role]}</span>
              </span>
              <ChevronsUpDownIcon className="size-4 text-muted-foreground group-data-[collapsible=icon]:hidden" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side={variant === "sidebar" ? "top" : "bottom"} className="w-60">
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="font-medium">{user.displayName}</span>
            <span className="text-xs font-normal text-muted-foreground">
              @{user.username} · {ROLE_LABEL[user.role]}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
            Farbschema
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
            <DropdownMenuRadioItem value="light">
              <SunIcon />
              Hell
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <MoonIcon />
              Dunkel
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">
              <MonitorIcon />
              System
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setPwOpen(true)}>
            <KeyRoundIcon />
            Passwort ändern
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={logout} variant="destructive">
            <LogOutIcon />
            Abmelden
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={pwOpen} onOpenChange={setPwOpen} />
    </>
  );
}
