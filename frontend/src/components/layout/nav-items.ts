import {
  ClipboardListIcon,
  ImageIcon,
  MessageSquareIcon,
  SettingsIcon,
  TargetIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/types/api";

export interface NavItem {
  to: string;
  label: string;
  /** Kurzform für die Bottom-Nav (mit weichem Trennstrich für Umbruch). */
  shortLabel?: string;
  icon: LucideIcon;
  roles?: Role[];
  /** Woche (?kw=) beim Navigieren mitnehmen. */
  keepsWeek?: boolean;
  badge?: "chat";
  end?: boolean;
}

export const MAIN_NAV: NavItem[] = [
  {
    to: "/",
    label: "Aktuelle Absätze",
    shortLabel: "Absätze",
    icon: ClipboardListIcon,
    keepsWeek: true,
    end: true,
  },
  {
    to: "/wochenmonitoring",
    label: "Wochenmonitoring",
    shortLabel: "Wochen\u00admonitoring",
    icon: TargetIcon,
    keepsWeek: true,
  },
  { to: "/chat", label: "Chat", icon: MessageSquareIcon, badge: "chat" },
  { to: "/provisionierung", label: "Provisionierung", shortLabel: "Provisio\u00adnierung", icon: ImageIcon },
];

export const ADMIN_NAV: NavItem[] = [
  { to: "/aufschluesselung", label: "Aufschlüsselung", icon: UsersIcon, roles: ["admin"], keepsWeek: true },
  { to: "/admin", label: "Admin", icon: SettingsIcon, roles: ["admin"] },
];

export function visibleFor(items: NavItem[], role: Role | undefined): NavItem[] {
  return items.filter((i) => !i.roles || (role && i.roles.includes(role)));
}
