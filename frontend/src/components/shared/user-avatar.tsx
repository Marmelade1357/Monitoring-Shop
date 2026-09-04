import { cn } from "cn";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const PALETTE = [
  "bg-primary/15 text-primary",
  "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  "bg-teal-500/15 text-teal-700 dark:text-teal-300",
];

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

interface UserAvatarProps {
  name: string;
  online?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClass = { sm: "size-7 text-[11px]", md: "size-8 text-xs", lg: "size-10 text-sm" };

export function UserAvatar({ name, online, size = "md", className }: UserAvatarProps) {
  const color = PALETTE[hashString(name) % PALETTE.length];
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <Avatar className={cn(sizeClass[size])}>
        <AvatarFallback className={cn("font-semibold", color)}>{initialsOf(name)}</AvatarFallback>
      </Avatar>
      {online !== undefined && (
        <span
          aria-label={online ? "online" : "offline"}
          role="img"
          className={cn(
            "absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-background",
            online ? "bg-success" : "bg-muted-foreground/40"
          )}
        />
      )}
    </span>
  );
}
