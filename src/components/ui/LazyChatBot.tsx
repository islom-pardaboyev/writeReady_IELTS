import { lazy, Suspense, type ComponentProps } from 'react';
import type { ChatBot } from './ChatBot';

// The assistant floats over the page, so it downloads after the page has drawn.
// If its code cannot be fetched, the page simply has no assistant.
const Assistant = lazy(() =>
  import('./ChatBot').then(
    (m) => ({ default: m.ChatBot }),
    () => ({ default: (() => null) as unknown as typeof ChatBot }),
  ),
);

export function LazyChatBot(props: ComponentProps<typeof ChatBot>) {
  return (
    <Suspense fallback={null}>
      <Assistant {...props} />
    </Suspense>
  );
}
