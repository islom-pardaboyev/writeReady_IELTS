import { useState, type ImgHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** A round picture that shows a pulsing circle in its place until it has arrived. */
export function LoadingImg({ src, className, onLoad, onError, ...props }: ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  // The address that has finished, so a new one pulses again.
  const [done, setDone] = useState<string | null>(null);
  return (
    <img
      {...props}
      src={src}
      // A picture already in the cache can be complete before onLoad is heard.
      ref={(el) => { if (el?.complete && el.naturalWidth) setDone(src); }}
      onLoad={(e) => { setDone(src); onLoad?.(e); }}
      onError={(e) => { setDone(src); onError?.(e); }}
      className={cn(className, done !== src && 'animate-pulse bg-ds-track motion-reduce:animate-none')}
    />
  );
}
