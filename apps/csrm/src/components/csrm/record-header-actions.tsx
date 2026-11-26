'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/*
 * The record's page header is rendered once, by the record's layout (18-UI-SPEC §1.1; D-06; X-58), while what it carries
 * depends on the route below it: the Overview places 19-12's released `Print report` and `Export {assessment number}` (with
 * 17.2-14's `History`), the Risks route places its own later (18-19). A route places them with RegisterRecordHeaderActions;
 * the header renders them through RecordHeaderActionsOutlet, and its own fallback (`History`, from the gate on) when the
 * route places none, so `History` shows exactly once on each route. The header's live status works the same way: the
 * Overview's editor places the badge it keeps current, and the header shows the layout's served badge otherwise.
 *
 * A placed status outlives its route (the layout's render stays across the record's routes, so its served badge would
 * otherwise go back to the value the record was first read with) until the layout's own read moves past the value the
 * route was served. Zod-free and small: the layout's only client modules are this one and the local navigation.
 */

type Placed = { readonly node: ReactNode; readonly served?: string };
type Slots = { readonly actions: Placed | null; readonly status: Placed | null };
type Place = (slot: keyof Slots, placed: Placed | null) => void;

const SlotsContext = createContext<Slots>({ actions: null, status: null });
const PlaceContext = createContext<Place | null>(null);

export function RecordHeaderActionsProvider({ children }: { children: ReactNode }) {
  const [slots, setSlots] = useState<Slots>({ actions: null, status: null });
  const [place] = useState<Place>(() => (slot: keyof Slots, placed: Placed | null) => setSlots((current) => ({ ...current, [slot]: placed })));
  return (
    <PlaceContext.Provider value={place}>
      <SlotsContext.Provider value={slots}>{children}</SlotsContext.Provider>
    </PlaceContext.Provider>
  );
}

/** The header's actions: the route's own when it placed any, else the header's fallback. */
export function RecordHeaderActionsOutlet({ fallback }: { fallback?: ReactNode }) {
  const { actions } = useContext(SlotsContext);
  return <>{actions ? actions.node : fallback}</>;
}

/** The header's status: the route's live badge while the layout's read has not moved past it, else the served badge. */
export function RecordHeaderStatusOutlet({ served, children }: { served: string; children: ReactNode }) {
  const { status } = useContext(SlotsContext);
  return <>{status && status.served === served ? status.node : children}</>;
}

/** Places this route's header actions while it is mounted. Renders nothing where it stands. */
export function RegisterRecordHeaderActions({ children }: { children: ReactNode }) {
  const place = useContext(PlaceContext);
  useEffect(() => {
    if (!place) return undefined;
    place('actions', { node: children });
    return () => place('actions', null);
  }, [children, place]);
  return null;
}

/** Places a live status badge, read against the value this route was served (`served`). It is kept after the route goes. */
export function RegisterRecordHeaderStatus({ served, children }: { served: string; children: ReactNode }) {
  const place = useContext(PlaceContext);
  useEffect(() => {
    place?.('status', { node: children, served });
  }, [children, place, served]);
  return null;
}
