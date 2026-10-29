// Sticky-breadcrumb primitive shared by the admin console screens: a provider, a registration hook and the bar.
// The Dashboard shell owns CrumbsProvider + CrumbsBar - the bar is rendered once, pinned under the top nav inside
// the single `sticky top-0 z-30` wrapper, so the trail stays put while the screen underneath scrolls.
// Editor and detail screens register their own trail through useCrumbs; list screens register none and the bar hides.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';

// ------------------------------------------------------------------ contract and context

/** One breadcrumb segment: visible label plus the handler that navigates back to it (absent on the current page). */
export type Crumb = { label: string; onClick?: () => void };

// The whole context surface: the live trail and the only way to replace it.
type CrumbsApi = { trail: Crumb[]; setTrail: (t: Crumb[]) => void };

// null means 'mounted outside a provider', which lets the hook and the bar no-op instead of throwing.
const Ctx = createContext<CrumbsApi | null>(null);

// ------------------------------------------------------------------ provider (mounted once by the shell)

/** Holds the trail of whichever sub-screen is currently mounted so the pinned bar can render it. */
export function CrumbsProvider({ children }: { children: React.ReactNode }) {
  const [trail, setTrail] = useState<Crumb[]>([]);
  // Value identity only changes with the trail, so consumers re-render for crumbs and not for unrelated parent renders.
  const api = useMemo(() => ({ trail, setTrail }), [trail]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

// ------------------------------------------------------------------ registration hook (called by editor and detail screens)

/**
 * Publish the trail for the screen you are on. Pass [] (or skip the clickable crumb) on flat pages.
 * Registration re-runs only when the labels change, so the handler closures stay put and no render loop forms.
 */
export function useCrumbs(trail: Crumb[]) {
  const api = useContext(Ctx);
  // Refs are the escape hatch for the narrow dependency list below: the effect re-runs only when a label changes,
  // yet when it does it has to publish this render's array (with its fresh onClick closures), not a stale capture.
  const latest = useRef(trail);
  latest.current = trail;
  const apiRef = useRef(api);
  apiRef.current = api;
  // One string stands in for the array: labels joined with NUL, a character no label can contain, so two short
  // labels can never collapse into the same key as one long label. Keying on that key - not on `trail`, a fresh
  // array every render - is what stops setTrail -> context -> re-render -> effect from looping.
  const key = trail.map((c) => c.label).join('\u0000');

  useEffect(() => {
    const a = apiRef.current;
    // No provider above this component: there is no bar to feed, and returning here skips the cleanup too.
    if (!a) return;
    a.setTrail(latest.current);
    // Unmount (or a re-registration) empties the trail so the pinned bar collapses with the screen that owned it.
    return () => a.setTrail([]);
  }, [key]);
}

// ------------------------------------------------------------------ bar (rendered once, inside the sticky block)

/** Breadcrumb strip that sticks to the shell's sticky block, i.e. right under the top navigation bar. */
export function CrumbsBar() {
  const api = useContext(Ctx);
  // Missing provider and empty trail both mean 'this screen has no trail' -> the strip takes up no space at all.
  const trail = api?.trail ?? [];
  if (trail.length === 0) return null;

  return (
    <div className="bg-white border-b border-slate-200/80 shadow-[0_1px_0_rgba(15,23,42,0.02)]">
      <nav aria-label="Breadcrumb" className="max-w-[1400px] mx-auto px-4 sm:px-8 py-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        {trail.map((c, i) => {
          // The terminal crumb is where the user already is, so it stays text even if a handler was passed.
          const last = i === trail.length - 1;
          // Chevron only between crumbs; the first clickable crumb doubles as the 'back' affordance (arrow + underline).
          return (
            <React.Fragment key={`${c.label}-${i}`}>
              {i > 0 && <ChevronRight className="w-3 h-3 text-slate-300 shrink-0" />}
              {c.onClick && !last ? (
                <button
                  onClick={c.onClick}
                  className={`flex items-center gap-1.5 font-bold text-[#094777] hover:text-[#07385e] cursor-pointer ${i === 0 ? 'underline-offset-2 hover:underline' : ''}`}
                >
                  {i === 0 && <ArrowLeft className="w-3.5 h-3.5" />}
                  {c.label}
                </button>
              ) : (
                <span className={last ? 'font-semibold text-slate-700' : 'text-slate-500'}>{c.label}</span>
              )}
            </React.Fragment>
          );
        })}
      </nav>
    </div>
  );
}
