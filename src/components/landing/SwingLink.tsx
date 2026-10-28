import { useEffect, useRef, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowDown } from 'lucide-react';

// A ring on a flexible rope, hanging from a bar at the top of the hero. The
// rope is a chain of short segments under gravity, so it bends when the ring
// is pulled and swings back to rest when let go. The pivot never moves. A
// short click still goes to the videos section.

const SEGMENTS = 12;
const GRAVITY = 640; // px/s²: gives a swing of about 4 seconds at 260px
const DAMPING = 0.996; // per step: friction takes away a little energy each step
const STEP = 1 / 60;
const RING_RADIUS = 72; // px: half of the ring's 144px width
const CLICK_SLOP = 5; // px: a drag shorter than this is a click
const IDLE_PUSH = 30; // px/s²: a gentle push that keeps the ring moving at rest
const IDLE_PERIOD = 4; // seconds: the push's rhythm, matched to the swing

interface Vec {
  x: number;
  y: number;
}

interface Rope {
  now: Vec[]; // where each point is
  before: Vec[]; // where each point was last step, which gives its speed
  length: number;
  dragging: boolean;
  target: Vec; // the cursor, from the pivot, while dragging
  velocity: Vec; // the ring's speed from the cursor, handed over on release
  moved: boolean;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  clock: number;
}

function ropeLength() {
  return window.matchMedia('(min-width: 1024px)').matches ? 260 : 200;
}

function hanging(length: number): Vec[] {
  // Starts pulled a little to one side, so the first swing is visible.
  const angle = 0.18;
  return Array.from({ length: SEGMENTS + 1 }, (_, i) => {
    const d = (i / SEGMENTS) * length;
    return { x: d * Math.sin(angle), y: d * Math.cos(angle) };
  });
}

export function SwingLink() {
  const pivotRef = useRef<HTMLDivElement>(null);
  const ropeRef = useRef<SVGPathElement>(null);
  const ringRef = useRef<HTMLAnchorElement>(null);
  const rope = useRef<Rope | null>(null);

  // The physics loop: gravity, friction and constraints that keep each
  // segment the same length. The ring is pinned to the cursor while dragged.
  useEffect(() => {
    const length = ropeLength();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const segment = length / SEGMENTS;
    const r: Rope = {
      now: hanging(length),
      before: hanging(length),
      length,
      dragging: false,
      target: { x: 0, y: 0 },
      velocity: { x: 0, y: 0 },
      moved: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      lastTime: 0,
      clock: 0,
    };
    rope.current = r;

    const step = () => {
      const { now, before } = r;
      r.clock += STEP;
      const push = !reduced && !r.dragging ? IDLE_PUSH * Math.sin((2 * Math.PI * r.clock) / IDLE_PERIOD) : 0;

      // Verlet integration: each point keeps its speed, loses a little, and
      // falls. The point under the cursor is not moved by physics.
      for (let i = 1; i <= SEGMENTS; i++) {
        if (i === SEGMENTS && r.dragging) continue;
        const vx = (now[i].x - before[i].x) * DAMPING;
        const vy = (now[i].y - before[i].y) * DAMPING;
        before[i] = { ...now[i] };
        now[i] = {
          x: now[i].x + vx + push * STEP * STEP,
          y: now[i].y + vy + GRAVITY * STEP * STEP,
        };
      }
      if (r.dragging) now[SEGMENTS] = { ...r.target };

      // Keep each segment at its length. The top is fixed to the bar.
      for (let pass = 0; pass < 8; pass++) {
        for (let i = 0; i < SEGMENTS; i++) {
          const a = now[i];
          const b = now[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 1e-6;
          const diff = (d - segment) / d;
          if (i === 0) {
            b.x -= dx * diff;
            b.y -= dy * diff;
          } else if (i + 1 === SEGMENTS && r.dragging) {
            a.x += dx * diff;
            a.y += dy * diff;
          } else {
            a.x += dx * diff * 0.5;
            a.y += dy * diff * 0.5;
            b.x -= dx * diff * 0.5;
            b.y -= dy * diff * 0.5;
          }
        }
      }
    };

    const draw = () => {
      const ring = ringRef.current;
      const path = ropeRef.current;
      const end = r.now[SEGMENTS];
      if (path) {
        path.setAttribute('d', r.now.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '));
      }
      if (ring) ring.style.transform = `translate(${end.x - RING_RADIUS}px, ${end.y - RING_RADIUS}px)`;
    };

    let frame = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      acc += Math.min((now - last) / 1000, 1 / 20);
      last = now;
      while (acc >= STEP) {
        step();
        acc -= STEP;
      }
      draw();
      frame = requestAnimationFrame(loop);
    };
    draw();
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  // The cursor from the pivot, limited to the rope's length: the ring can be
  // pulled anywhere within reach, and it stops at the end of the rope.
  const toTarget = (clientX: number, clientY: number, r: Rope) => {
    const pivot = pivotRef.current?.getBoundingClientRect();
    if (!pivot) return;
    const dx = clientX - pivot.left;
    const dy = clientY - pivot.top;
    const d = Math.hypot(dx, dy) || 1;
    const reach = Math.min(d, r.length);
    r.target = { x: (dx / d) * reach, y: (dy / d) * reach };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLAnchorElement>) => {
    const r = rope.current;
    if (!r || (e.pointerType === 'mouse' && e.button !== 0)) return;
    // Stops the browser from selecting the text under the drag, and from
    // starting its own drag of the link (which would cancel the pointer).
    e.preventDefault();
    document.body.style.userSelect = 'none';
    r.dragging = true;
    r.moved = false;
    r.startX = e.clientX;
    r.startY = e.clientY;
    r.lastX = e.clientX;
    r.lastY = e.clientY;
    r.lastTime = performance.now();
    r.velocity = { x: 0, y: 0 };
    toTarget(e.clientX, e.clientY, r);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLAnchorElement>) => {
    const r = rope.current;
    if (!r || !r.dragging) return;
    if (Math.hypot(e.clientX - r.startX, e.clientY - r.startY) > CLICK_SLOP) r.moved = true;
    const now = performance.now();
    const dt = Math.max((now - r.lastTime) / 1000, 1 / 240);
    // Smoothed, so the release speed follows the hand, not one jittery event.
    r.velocity = {
      x: r.velocity.x * 0.5 + ((e.clientX - r.lastX) / dt) * 0.5,
      y: r.velocity.y * 0.5 + ((e.clientY - r.lastY) / dt) * 0.5,
    };
    r.lastX = e.clientX;
    r.lastY = e.clientY;
    r.lastTime = now;
    toTarget(e.clientX, e.clientY, r);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLAnchorElement>) => {
    const r = rope.current;
    if (!r || !r.dragging) return;
    r.dragging = false;
    document.body.style.userSelect = '';
    // The ring leaves the hand with the speed the hand had: its last point is
    // set one step behind, so the physics carries it on from there.
    const end = r.now[SEGMENTS];
    const speed = Math.hypot(r.velocity.x, r.velocity.y);
    const cap = 1500;
    const k = speed > cap ? cap / speed : 1;
    r.before[SEGMENTS] = {
      x: end.x - (r.velocity.x * k) * STEP,
      y: end.y - (r.velocity.y * k) * STEP,
    };
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  // A drag must not also follow the link.
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    const r = rope.current;
    if (r?.moved) e.preventDefault();
    if (r) r.moved = false;
  };

  return (
    <div ref={pivotRef} className="relative h-0 w-0">
      <span aria-hidden="true" className="absolute -left-10 -top-1.5 block h-1.5 w-20 rounded-full bg-white/70" />
      <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 overflow-visible" width="1" height="1">
        <path ref={ropeRef} fill="none" stroke="rgb(255 255 255 / 0.8)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <a
        ref={ringRef}
        href="#videos"
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
        className="group absolute left-0 top-0 grid size-36 touch-none cursor-grab place-items-center rounded-full bg-[#ffdf8a] text-[#14132b] no-underline shadow-[0_18px_32px_-14px_rgb(0_0_0/0.45)] select-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white active:cursor-grabbing"
      >
        <span className="flex flex-col items-center gap-1 text-center">
          <span className="font-display text-lg font-extrabold leading-tight tracking-[-0.01em]">See how it works</span>
          <ArrowDown className="size-5" aria-hidden="true" />
        </span>
      </a>
    </div>
  );
}
