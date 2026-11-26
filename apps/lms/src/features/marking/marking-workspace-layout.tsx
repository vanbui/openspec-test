import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type WorkspaceTab = 'essay' | 'marking' | 'ai';
const LayoutContext = createContext({
  mobile: false,
  selected: 'marking' as WorkspaceTab,
  select: (_tab: WorkspaceTab, _target?: string) => {},
});
export const useMarkingLayout = () => useContext(LayoutContext);

/** Always mounted: only semantics and visibility change at the breakpoint. */
export function MarkingPanel({
  value,
  children,
  className = '',
}: {
  value: WorkspaceTab;
  children: ReactNode;
  className?: string;
}) {
  const { mobile, selected } = useMarkingLayout();
  return (
    <TabsContent
      forceMount
      value={value}
      role={mobile ? 'tabpanel' : undefined}
      aria-labelledby={mobile ? `marking-tab-${value}` : undefined}
      tabIndex={mobile ? 0 : undefined}
      hidden={mobile && selected !== value}
      data-marking-panel={value}
      className={`lms-marking-panel ${className}`}
    >
      {children}
    </TabsContent>
  );
}

export function MarkingTabList() {
  const { mobile } = useMarkingLayout();
  if (!mobile) return null;
  return (
    <TabsList aria-label="Marking workspace" className="lms-marking-tabs">
      {(['essay', 'marking', 'ai'] as const).map((value) => (
        <TabsTrigger key={value} id={`marking-tab-${value}`} value={value}>
          {value === 'ai' ? 'AI' : value === 'essay' ? 'Essay' : 'Marking'}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

/** Geometry only; the coordinator retains every draft and asynchronous owner. */
export function MarkingWorkspaceLayout({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  // Desktop during SSR and hydration; subscribe only after the stable tree mounts.
  const [mobile, setMobile] = useState(false);
  const [selected, setSelected] = useState<WorkspaceTab>('marking');
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const select = (tab: WorkspaceTab, target?: string) => {
    setSelected(tab);
    if (target)
      window.setTimeout(
        () => root.current?.querySelector<HTMLElement>(target)?.focus(),
        0,
      );
  };
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(width < 1280px)');
    const update = () => {
      if (query.matches) {
        const panel = document.activeElement?.closest<HTMLElement>(
          '[data-marking-panel]',
        );
        if (panel) setSelected(panel.dataset.markingPanel as WorkspaceTab);
      } else if (document.activeElement?.closest('[role="tablist"]')) {
        root.current
          ?.querySelector<HTMLElement>(
            `[data-marking-panel="${selectedRef.current}"]`,
          )
          ?.focus();
      }
      setMobile(query.matches);
    };
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useLayoutEffect(() => {
    const workspace = root.current;
    const bar = workspace?.querySelector<HTMLElement>(
      '.lms-marking-action-bar',
    );
    if (!workspace || !bar) return;
    const page = document.documentElement;
    const measure = () => {
      const height = `${bar.getBoundingClientRect().height}px`;
      workspace.style.setProperty('--marking-bar-height', height);
      // The document scrolls, so reserve the bar there too: focused fields and carets stay above it (WCAG 2.4.11).
      page.style.scrollPaddingBottom = `calc(${height} + 16px)`;
    };
    measure();
    const reset = () => page.style.removeProperty('scroll-padding-bottom');
    if (typeof ResizeObserver === 'undefined') return reset;
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      reset();
    };
  }, []);
  return (
    <LayoutContext.Provider value={{ mobile, selected, select }}>
      <Tabs
        ref={root}
        value={selected}
        onValueChange={(value) => setSelected(value as WorkspaceTab)}
        activationMode="manual"
        className="lms-marking-workspace min-w-0 break-words"
      >
        {children}
      </Tabs>
    </LayoutContext.Provider>
  );
}
