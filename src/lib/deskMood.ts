/** Who the student at the sign-in desk is looking at, and what they say. */
export type DeskFace = 'smile' | 'calm' | 'eyesclosed' | 'awe' | 'concerned' | 'cute' | 'explaining';

export function deskMood(s: {
  signingUp: boolean;
  view: 'form' | 'forgot' | 'code' | 'centre';
  focus: 'email' | 'password' | null;
  passwordShown: boolean;
  problem: boolean;
  busy: boolean;
}): { face: DeskFace; say: string } {
  if (s.problem) return { face: 'concerned', say: 'Let’s check that again.' };
  if (s.view === 'forgot') return { face: 'explaining', say: 'No password? No problem.' };
  if (s.view === 'code') return { face: 'explaining', say: 'Look in your email.' };
  if (s.busy) return { face: 'cute', say: 'One moment.' };
  if (s.focus === 'password') {
    return s.passwordShown ? { face: 'awe', say: 'Oh! Now I can see it.' } : { face: 'eyesclosed', say: 'I’m not looking.' };
  }
  if (s.focus === 'email') return { face: 'calm', say: s.signingUp ? 'Nice to meet you.' : 'Which desk is yours?' };
  if (s.view === 'centre') return { face: 'smile', say: 'Welcome to class.' };
  return { face: 'smile', say: s.signingUp ? 'Hi! This desk is free.' : 'Good to see you again.' };
}
