import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { needsGoal } from '@/lib/studyGoal';
import { inTelegram } from '@/lib/telegramWebApp';

/** The pages a brand-new student is stopped on for the two welcome steps. Never a link they followed from the bot, or a report. */
const ASK_ON = (pathname: string) =>
  pathname === '/dashboard' || pathname.startsWith('/writing/') || pathname === '/account' || pathname === '/pricing';

/**
 * Sends a new account to /welcome (two short steps: the band they need and
 * their exam date) the first time it reaches the dashboard or a writing mode,
 * then on to where it was going. Asked once: skipping saves a goal too
 * (src/lib/studyGoal.ts). Not inside the Telegram Mini App.
 */
export function GoalRedirect() {
  const { user, profile, loading } = useAuth();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const ask = !loading && !!user && ASK_ON(pathname) && needsGoal(profile) && !inTelegram();

  useEffect(() => {
    if (ask) navigate(`/welcome?next=${encodeURIComponent(pathname + search)}`, { replace: true });
  }, [ask, navigate, pathname, search]);

  return null;
}
