"use client";

import {
  createContext,
  type CSSProperties,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { PiSidebarSimple } from "react-icons/pi";

import { useMediaQuery } from "@/hooks/use-media-query";
import { useStoredChoice } from "@/hooks/use-stored-choice";
import { useStoredNumber } from "@/hooks/use-stored-number";
import { ASK_AGENT_EVENT } from "@/lib/agent/ask";
import { cn } from "@/lib/utils";

import { HeadingContext } from "./HeadingContext";
import { RailContext } from "./RailContext";
import { ResizeHandle } from "./ResizeHandle";
import { NewStrategyIcon, StrategyList } from "./StrategyList";

type PanelId = "strategies" | "chat" | "studio";

const LABEL: Record<PanelId, string> = {
  strategies: "Strategies",
  chat: "Chat",
  studio: "Studio",
};

const PANEL = "flex min-h-0 min-w-0 flex-col print:overflow-visible";
// All three panels are cards, so the conversation has edges of its own
const CARD =
  "bg-block-surface overflow-hidden rounded-3xl shadow-sm ring-1 ring-black/[0.04] dark:ring-white/[0.06]";
const HEADER =
  "flex h-14 flex-none items-center justify-between gap-2 px-5 text-base font-medium print:hidden";
const HEADER_BUTTON =
  "text-ink-200 hover:text-ink-100 hover:bg-hover-bg -mr-2 flex size-9 flex-none items-center justify-center rounded-full transition-colors max-lg:hidden";

// The narrowest a side can be dragged, in pixels
const SIDE_MIN = 224;
// In shares, so the conversation stays the widest at every width
const SIDE = "minmax(14rem,1fr)";
// Written as a track like the open ones (a length and a share), so the browser can ease a column between open and shut
const SHUT = "minmax(3.5rem,0fr)";
// The list holds only names, so it takes less than the studio
const LIST = "minmax(14rem,0.7fr)";
const MIDDLE = "minmax(22rem,1.85fr)";
// The studio when something is open in it and needs the width to be read
const ROOMY = "minmax(0,1.6fr)";
// The gap between two panels, which is also where they are dragged from
const GAP = "1rem";
const RAIL =
  "flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto pb-3 max-lg:hidden print:hidden";

// The strategy's name, its status and its menu, on one line
const HEADING =
  "flex h-14 flex-none items-center gap-3 print:hidden [&_h1]:truncate [&_h1]:text-base [&_h1]:leading-6 [&_input]:text-base [&_button]:min-w-0";
// Narrower than this, the panels are behind tabs
const PHONE = "(max-width: 1023px)";

const LIST_CHOICES = ["open", "shut"] as const;

// Narrower than this, the conversation and both sides don't fit, so only one side is open at a time
const CRAMPED = "(max-width: 1279px)";

// A width the person dragged to. It gives way, down to the minimum, when the window can't fit it.
const toDraggedColumn = (width: number) => `minmax(14rem,${width}px)`;

type Studio = {
  // Told by what is in the studio whether it needs room: a list of tiles doesn't, a report does
  setNeedsRoom: (needsRoom: boolean) => void;
  // The place in the panel's header for what is open, which stays put while it is scrolled
  headerSlot: HTMLElement | null;
};

// Sent on the window when something outside the studio has opened one of its sections
export const SHOW_STUDIO_EVENT = "stocks:show-studio";

const StudioContext = createContext<Studio>({
  setNeedsRoom: () => {},
  headerSlot: null,
});
export const useStudio = () => useContext(StudioContext);

type NotebookLayoutProps = {
  // What is open, at the head of the conversation
  heading?: ReactNode;
  // What can be done with it, at the head of the studio
  actions?: ReactNode;
  // Brings its own header and scrolls itself
  chat: ReactNode;
  studio: ReactNode;
  // The one a phone opens on
  initialTab?: PanelId;
};

// A panel's name and the button that shuts it to a strip, or opens it again
function PanelHeader({
  id,
  isShut,
  onToggle,
  onSlot,
}: {
  id: PanelId;
  isShut: boolean;
  onToggle: () => void;
  // Takes the name's place once something is put in it
  onSlot?: (slot: HTMLElement | null) => void;
}) {
  const name = LABEL[id].toLowerCase();

  return (
    <div className={cn(HEADER, isShut && "lg:justify-center lg:px-0")}>
      {id === "studio" && (
        <div
          ref={onSlot}
          className={cn("peer min-w-0 empty:hidden", isShut && "lg:hidden")}
        />
      )}
      <h2
        className={cn(
          id === "studio" && "hidden peer-empty:block",
          isShut && "lg:!hidden"
        )}
      >
        {LABEL[id]}
      </h2>
      <button
        type="button"
        aria-label={isShut ? `Show ${name}` : `Hide ${name}`}
        aria-expanded={!isShut}
        onClick={onToggle}
        className={cn(HEADER_BUTTON, isShut && "mr-0")}
      >
        <PiSidebarSimple
          aria-hidden="true"
          size={19}
          className={cn(id === "studio" && "-scale-x-100")}
        />
      </button>
    </div>
  );
}

// The workspace everything about a strategy is done in: the list of strategies, the conversation, and what has been made, side by side. Below
// the width where the three fit, one at a time behind tabs. Each scrolls on its own, and the page itself doesn't.
export function NotebookLayout({
  heading,
  actions,
  chat,
  studio,
  initialTab = "studio",
}: NotebookLayoutProps) {
  const [tab, setTab] = useState<PanelId>(initialTab);
  const isCramped = useMediaQuery(CRAMPED);
  const isPhone = useMediaQuery(PHONE);
  const [isStudioShut, setStudioShut] = useState(false);
  // Where there is room, the list stays as the person left it from one strategy to the next
  const [listChoice, setListChoice] = useStoredChoice(
    "stocks:strategies-panel",
    LIST_CHOICES,
    "open"
  );
  // Where there is room for only one side, the list is shut until asked for, as the studio holds what was made
  const [isListOpenCramped, setListOpenCramped] = useState(false);
  const isListShut = isCramped ? !isListOpenCramped : listChoice === "shut";

  // Opening one side where there is room for only one shuts the other
  const openList = () => {
    if (!isCramped) return setListChoice("open");
    setListOpenCramped(true);
    setStudioShut(true);
  };
  const shutList = () => {
    if (!isCramped) return setListChoice("shut");
    setListOpenCramped(false);
  };
  const openStudio = () => {
    setStudioShut(false);
    setListOpenCramped(false);
  };

  // The window has narrowed with both sides open: the list gives way
  if (isCramped && !isListShut && !isStudioShut) setListOpenCramped(false);
  const [needsRoom, setNeedsRoom] = useState(true);
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const [studioRail, setStudioRail] = useState<HTMLElement | null>(null);
  const [listWidth, setListWidth] = useStoredNumber("stocks:strategies-width");
  const [studioWidth, setStudioWidth] = useStoredNumber("stocks:studio-width");
  const studioRailContext = useMemo(
    () => ({
      slot: studioRail,
      show: () => {
        setStudioShut(false);
        setListOpenCramped(false);
      },
    }),
    [studioRail]
  );
  const studioContext = useMemo(
    () => ({ setNeedsRoom, headerSlot }),
    [headerSlot]
  );
  const tabs: PanelId[] = ["strategies", "chat", "studio"];

  // A button anywhere that asks the agent something takes the person to where the answer will be
  useEffect(() => {
    const showChat = () => setTab("chat");
    window.addEventListener(ASK_AGENT_EVENT, showChat);
    return () => window.removeEventListener(ASK_AGENT_EVENT, showChat);
  }, []);

  // The same for the studio: its tab on a phone, and open again if it was shut
  useEffect(() => {
    const showStudio = () => {
      setTab("studio");
      setStudioShut(false);
      setListOpenCramped(false);
    };
    window.addEventListener(SHOW_STUDIO_EVENT, showStudio);
    return () => window.removeEventListener(SHOW_STUDIO_EVENT, showStudio);
  }, []);

  const getStudioColumn = () => {
    if (isStudioShut) return SHUT;
    if (studioWidth) return toDraggedColumn(studioWidth);
    return needsRoom ? ROOMY : SIDE;
  };
  const getListColumn = () => {
    if (isListShut) return SHUT;
    return listWidth ? toDraggedColumn(listWidth) : LIST;
  };
  const columns = [getListColumn(), GAP, MIDDLE, GAP, getStudioColumn()].join(
    " "
  );
  // On a phone the tab says which panel is there
  const getPanelClass = (id: PanelId) =>
    cn(PANEL, tab !== id && "max-lg:hidden");

  return (
    <div
      data-workspace
      data-phone-tabs
      className="flex h-[calc(100dvh-4.75rem)] min-h-[28rem] flex-col gap-2 pt-3 print:h-auto print:pt-0"
    >
      {/* On a phone the studio is a tab of its own, so the name stays above the tabs for all of them */}
      {heading && isPhone && (
        <div className={cn(HEADING, "px-3")}>{heading}</div>
      )}

      <div
        role="tablist"
        aria-label="Workspace"
        className="bg-block-surface flex flex-none gap-1 rounded-full p-1 lg:hidden print:hidden"
      >
        {tabs.map(id => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "min-h-9 flex-1 rounded-full text-[13px] font-medium transition-colors",
              tab === id ? "bg-hover-bg dark:bg-white/10" : "text-ink-400"
            )}
          >
            {LABEL[id]}
          </button>
        ))}
      </div>

      <div
        style={{ "--columns": columns } as CSSProperties}
        className={cn(
          "grid min-h-0 flex-1 grid-cols-1 grid-rows-1 gap-4 lg:grid-cols-[var(--columns)] lg:gap-0 print:block",
          // A panel eases open or shut, but follows the pointer exactly while it is being dragged
          "in-data-dragging:transition-none motion-reduce:transition-none lg:transition-[grid-template-columns] lg:duration-300 lg:ease-in-out"
        )}
      >
        <section
          aria-label="Strategies"
          className={cn(getPanelClass("strategies"), CARD, "print:hidden")}
        >
          <PanelHeader
            id="strategies"
            isShut={isListShut}
            onToggle={() => (isListShut ? openList() : shutList())}
          />
          {isListShut && (
            <div className={RAIL}>
              <NewStrategyIcon />
            </div>
          )}
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3",
              isListShut && "lg:hidden"
            )}
          >
            <StrategyList />
          </div>
        </section>
        <ResizeHandle
          side="left"
          label="Resize strategies"
          min={SIDE_MIN}
          isDisabled={isListShut}
          onResize={setListWidth}
        />

        <section
          aria-label="Chat"
          className={cn(getPanelClass("chat"), CARD, "print:hidden")}
        >
          {heading && !isPhone && (
            <div className={cn(HEADING, "px-5")}>{heading}</div>
          )}
          <div className="min-h-0 flex-1">
            <HeadingContext value={Boolean(heading)}>{chat}</HeadingContext>
          </div>
        </section>

        <ResizeHandle
          side="right"
          label="Resize studio"
          min={SIDE_MIN}
          isDisabled={isStudioShut}
          onResize={setStudioWidth}
        />

        <section
          aria-label="Studio"
          className={cn(getPanelClass("studio"), CARD, "print:!flex")}
        >
          <PanelHeader
            id="studio"
            isShut={isStudioShut}
            onToggle={() => (isStudioShut ? openStudio() : setStudioShut(true))}
            onSlot={setHeaderSlot}
          />
          {actions && (
            <div
              className={cn(
                "flex flex-none flex-wrap items-center gap-2 px-3 pb-3 empty:hidden print:hidden [&>button]:h-10 [&>button]:flex-1 [&>button]:rounded-full",
                isStudioShut && "lg:hidden"
              )}
            >
              {actions}
            </div>
          )}
          {isStudioShut && <div ref={setStudioRail} className={RAIL} />}
          {/* Nothing in here sits under the app's header, so what sticks, sticks to the top of the panel */}
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3 [--shell-top:0px] print:overflow-visible",
              isStudioShut && "lg:hidden"
            )}
          >
            <RailContext value={studioRailContext}>
              <StudioContext value={studioContext}>{studio}</StudioContext>
            </RailContext>
          </div>
        </section>
      </div>
    </div>
  );
}
