import {
  CalendarDaysIcon,
  ClipboardListIcon,
  ImageIcon,
  MessageSquareIcon,
  PercentIcon,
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
  /** Sidebar-Gruppe innerhalb von MAIN_NAV (siehe AppSidebar) - bei ADMIN_NAV ungenutzt. */
  group?: "tagesgeschaeft" | "planung" | "zusammenarbeit";
  /** Mobil nicht in der unteren Leiste, sondern im "Mehr"-Menü (Platz für 5 Ziele). */
  mobileMore?: boolean;
}

export const MAIN_NAV: NavItem[] = [
  {
    to: "/",
    label: "Aktuelle Absätze",
    shortLabel: "Absätze",
    icon: ClipboardListIcon,
    keepsWeek: true,
    end: true,
    group: "tagesgeschaeft",
  },
  {
    to: "/wochenmonitoring",
    label: "Wochenmonitoring",
    shortLabel: "Woche",
    icon: TargetIcon,
    keepsWeek: true,
    group: "tagesgeschaeft",
  },
  {
    to: "/app-aktivierung",
    label: "App-Aktivierung CR",
    shortLabel: "App-CR",
    icon: PercentIcon,
    group: "tagesgeschaeft",
  },
  {
    to: "/wochenplan",
    label: "Wochenplan",
    shortLabel: "Plan",
    icon: CalendarDaysIcon,
    keepsWeek: true,
    group: "planung",
  },
  { to: "/chat", label: "Chat", icon: MessageSquareIcon, badge: "chat", group: "zusammenarbeit" },
  {
    to: "/provisionierung",
    label: "Provisionierung",
    shortLabel: "Provision",
    icon: ImageIcon,
    group: "zusammenarbeit",
    mobileMore: true,
  },
];

export const ADMIN_NAV: NavItem[] = [
  { to: "/aufschluesselung", label: "Aufschlüsselung", icon: UsersIcon, roles: ["admin"], keepsWeek: true },
  { to: "/admin", label: "Admin", icon: SettingsIcon, roles: ["admin"] },
];

export function visibleFor(items: NavItem[], role: Role | undefined): NavItem[] {
  return items.filter((i) => !i.roles || (role && i.roles.includes(role)));
}
