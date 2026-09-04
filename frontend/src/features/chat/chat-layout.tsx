import { useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { MessageSquareIcon } from "lucide-react";
import { cn } from "cn";
import { EmptyState } from "@/components/shared/states";
import { ContactList } from "./contact-list";

/** Desktop: Liste + Konversation. Mobil: /chat = Liste, /chat/… = Vollbild-Konversation. */
export default function ChatLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const conversationOpen = pathname !== "/chat";

  useEffect(() => {
    if (pathname !== "/chat") return;
    if (window.matchMedia("(min-width: 768px)").matches) navigate("team", { replace: true });
  }, [pathname, navigate]);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-background md:rounded-none">
      <aside
        className={cn(
          "flex w-full flex-col border-r bg-card md:w-80 md:shrink-0",
          conversationOpen && "hidden md:flex"
        )}
      >
        <ContactList className="flex-1" />
      </aside>
      <section className={cn("flex min-w-0 flex-1 flex-col", !conversationOpen && "hidden md:flex")}>
        {conversationOpen ? (
          <Outlet />
        ) : (
          <EmptyState
            icon={<MessageSquareIcon />}
            title="Wähle eine Konversation"
            description="Team-Chat oder eine Direktnachricht aus der Liste links."
            className="m-6"
          />
        )}
      </section>
    </div>
  );
}
