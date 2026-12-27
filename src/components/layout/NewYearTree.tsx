import { cn } from "@/lib/utils";

// New Year cheer beside the sidebar logo: 1 December to 15 January.
function inSeason(now = new Date()): boolean {
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 15);
}

export function NewYearTree({ className }: { className?: string }) {
  if (!inSeason()) return null;
  return (
    <svg width="24" height="30" viewBox="0 0 24 30" aria-hidden="true" className={cn("ny-tree shrink-0", className)}>
      <path fill="#8a5a3a" d="M10.5 25h3v4h-3z" />
      <path fill="#2f8a4e" d="M12 13l9 12.5H3z" />
      <path fill="#3fa562" d="M12 8.5 19.5 19h-15z" />
      <path fill="#5cc47d" d="M12 4l5.5 8.5h-11z" />
      <path fill="#f08a3c" d="M12 .5l1.2 2.6 2.8.3-2.1 1.9.6 2.8L12 6.7 9.5 8.1l.6-2.8L8 3.4l2.8-.3z" />
      <circle className="ny-bulb" cx="10.5" cy="11" r="1.3" fill="#ea5a4c" />
      <circle className="ny-bulb ny-bulb-2" cx="14.5" cy="16" r="1.4" fill="#f6f3ea" />
      <circle className="ny-bulb ny-bulb-3" cx="8.5" cy="17.5" r="1.4" fill="#8fb0ff" />
      <circle className="ny-bulb" cx="16.5" cy="23" r="1.5" fill="#ea5a4c" />
      <circle className="ny-bulb ny-bulb-2" cx="10.5" cy="22.8" r="1.5" fill="#f4d98a" />
    </svg>
  );
}
