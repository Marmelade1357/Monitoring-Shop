import { NavLink, useMatch } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { BrandMark, BrandWordmark } from "@/components/shared/brand";
import { UserMenu } from "@/components/layout/user-menu";
import { ADMIN_NAV, MAIN_NAV, visibleFor, type NavItem } from "@/components/layout/nav-items";
import { useAuth } from "@/hooks/use-auth";
import { useSocket } from "@/hooks/use-socket";
import { useWeekSearch } from "@/lib/week-params";

function NavEntry({ item }: { item: NavItem }) {
  const weekSearch = useWeekSearch();
  const { totalUnread } = useSocket();
  const isActive = !!useMatch({ path: item.to, end: item.end ?? false });
  const to = item.keepsWeek ? `${item.to}${weekSearch}` : item.to;
  const badge =
    item.badge === "chat" && totalUnread > 0 ? (totalUnread > 99 ? "99+" : String(totalUnread)) : null;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={isActive}
        tooltip={item.label}
        className="h-12 gap-3 px-3 text-sm [&_svg]:size-6 data-active:bg-primary/10 data-active:font-semibold data-active:text-primary data-active:hover:bg-primary/15 data-active:hover:text-primary"
      >
        <NavLink to={to} end={item.end} aria-current={isActive ? "page" : undefined}>
          <item.icon />
          <span>{item.label}</span>
        </NavLink>
      </SidebarMenuButton>
      {badge && (
        <SidebarMenuBadge className="bg-primary text-primary-foreground group-data-[collapsible=icon]:hidden">
          {badge}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}

export function AppSidebar() {
  const { user } = useAuth();
  const main = visibleFor(MAIN_NAV, user?.role);
  const admin = visibleFor(ADMIN_NAV, user?.role);

  return (
    <Sidebar collapsible="icon" className="hidden md:flex">
      <SidebarHeader className="h-20 justify-center border-b px-4 group-data-[collapsible=icon]:px-0">
        <div className="flex items-center gap-2 px-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <BrandMark className="size-10 [&_svg]:size-6" />
          <BrandWordmark className="group-data-[collapsible=icon]:hidden" />
        </div>
      </SidebarHeader>
      <SidebarContent className="gap-4 py-4">
        <SidebarGroup>
          <SidebarGroupLabel>Tagesgeschäft</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {main
                .filter((item) => item.group === "tagesgeschaeft")
                .map((item) => (
                  <NavEntry key={item.to} item={item} />
                ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Zusammenarbeit</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {main
                .filter((item) => item.group === "zusammenarbeit")
                .map((item) => (
                  <NavEntry key={item.to} item={item} />
                ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {admin.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>Verwaltung</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {admin.map((item) => (
                  <NavEntry key={item.to} item={item} />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t">
        <UserMenu />
      </SidebarFooter>
    </Sidebar>
  );
}
