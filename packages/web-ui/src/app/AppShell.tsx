import { Avatar, AvatarFallback } from "@fishaudio/design/avatar";
import { Badge } from "@fishaudio/design/badge";
import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { Drawer, DrawerContent, DrawerTitle } from "@fishaudio/design/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@fishaudio/design/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarItem,
} from "@fishaudio/design/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@fishaudio/design/tooltip";
import {
  AudioLines,
  ChevronsUpDown,
  Hash,
  LockKeyhole,
  LogOut,
  Moon,
  PanelLeft,
  PhoneCall,
  ShieldCheck,
  Sun,
  Terminal,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";

import { BrandLockup, BrandMark } from "../components/brand";
import { ShellTitleContext } from "../components/shell-title";
import { SoftTag, StatusDot } from "../components/status";
import type { Capabilities, MeResponse } from "../lib/api";
import { isDemoBuild, isDemoMode } from "../lib/demo-mode";
import { formatClock, formatPhone, initialsOf } from "../lib/format";
import {
  consultExpiresAt,
  useContactNames,
  useInboundContext,
  useLiveCalls,
  usePresence,
  type PendingConsult,
} from "../lib/queries";
import { Link, navigateSite } from "../lib/router";
import { useTheme } from "../lib/theme";
import { useNow } from "../lib/use-now";
import { callIdentity } from "../pages/calls/call-display";
import { NAV_LABEL, type NavKey } from "./routes";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-semantic-v2-border-inputFocus";

interface NavEntry {
  key: NavKey;
  to: string;
  icon: ReactNode;
}

const CALLS_NAV: NavEntry = { key: "calls", to: "/calls", icon: <PhoneCall /> };

const SETUP_NAV: NavEntry[] = [
  { key: "voice", to: "/voice", icon: <AudioLines /> },
  { key: "numbers", to: "/numbers", icon: <Hash /> },
  { key: "screening", to: "/screening", icon: <ShieldCheck /> },
  { key: "profile", to: "/profile", icon: <LockKeyhole /> },
];

function NavBody({
  active,
  liveCount,
  hasQuestion,
  dndOn,
  needsVoice,
  onNavigate,
}: {
  active: NavKey | null;
  liveCount: number;
  hasQuestion: boolean;
  dndOn: boolean;
  needsVoice: boolean;
  onNavigate?: () => void;
}) {
  const current = (key: NavKey) => (active === key ? ("page" as const) : undefined);
  return (
    <SidebarContent aria-label="Main">
      <SidebarItem
        asChild
        icon={<PhoneCall />}
        dot={hasQuestion}
        badge={
          liveCount > 0 ? (
            <Badge size="16" variant="success" appearance="soft">
              {liveCount} live
            </Badge>
          ) : undefined
        }
      >
        <Link to="/calls" aria-current={current("calls")} onClick={onNavigate}>
          {NAV_LABEL.calls}
        </Link>
      </SidebarItem>
      <SidebarGroup title="Your line">
        {SETUP_NAV.map((item) => (
          <SidebarItem
            key={item.key}
            asChild
            icon={item.icon}
            badge={
              item.key === "screening" && dndOn ? (
                <Badge size="16" variant="warning" appearance="soft">
                  DND
                </Badge>
              ) : item.key === "voice" && needsVoice ? (
                <Badge size="16" appearance="soft">
                  Set up
                </Badge>
              ) : undefined
            }
          >
            <Link to={item.to} aria-current={current(item.key)} onClick={onNavigate}>
              {NAV_LABEL[item.key]}
            </Link>
          </SidebarItem>
        ))}
      </SidebarGroup>
    </SidebarContent>
  );
}

/** The collapsed rail: the same destinations as 36px icon squares with their names on hover. */
function IconRail({
  active,
  liveCount,
  hasQuestion,
  footer,
}: {
  active: NavKey | null;
  liveCount: number;
  hasQuestion: boolean;
  footer: ReactNode;
}) {
  return (
    <div className="flex h-full w-[52px] flex-col items-center">
      <div className="flex h-[52px] shrink-0 items-center justify-center">
        <Link to="/calls" aria-label="Fish Line, by Fish Audio" className={cn("rounded-fish-md", focusRing)}>
          <BrandMark />
        </Link>
      </div>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col items-center gap-1 pt-2">
        {[CALLS_NAV, ...SETUP_NAV].map((item) => {
          const live = item.key === "calls" && liveCount > 0;
          const label =
            item.key === "calls" && hasQuestion
              ? `${NAV_LABEL.calls}, your agent has a question`
              : live
                ? `${NAV_LABEL.calls}, ${liveCount} live`
                : NAV_LABEL[item.key];
          return (
            <Tooltip key={item.key}>
              <TooltipTrigger asChild>
                <Link
                  to={item.to}
                  aria-label={label}
                  aria-current={active === item.key ? "page" : undefined}
                  className={cn(
                    "relative flex size-9 items-center justify-center rounded-fish-lg text-semantic-v2-text-description transition-colors duration-fast hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-text-title aria-[current=page]:bg-semantic-v2-fill-default aria-[current=page]:text-semantic-v2-text-title [&_svg]:size-4",
                    focusRing,
                  )}
                >
                  {item.icon}
                  {item.key === "calls" && (hasQuestion || live) ? (
                    <StatusDot
                      tone={hasQuestion ? "accent" : "success"}
                      live
                      className="absolute right-1.5 top-1.5"
                    />
                  ) : null}
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">{NAV_LABEL[item.key]}</TooltipContent>
            </Tooltip>
          );
        })}
      </nav>
      <div className="flex shrink-0 flex-col items-center pb-3 pt-2">{footer}</div>
    </div>
  );
}

/** Who can answer when the agent asks a question mid-call. */
function ReachableOn() {
  const presence = usePresence();
  const terminal =
    presence.cliInteractive || presence.cliDaemon
      ? { tone: "success" as const, label: presence.cliDaemon ? "Listening" : "In a session" }
      : presence.cliDaemon === null
        ? { tone: "neutral" as const, label: "Not reported" }
        : { tone: "neutral" as const, label: "Offline" };
  return (
    <div className="flex flex-col gap-1.5 px-1">
      <p className="font-body text-body-micro font-medium text-semantic-v2-text-description">
        Your agent can reach you on
      </p>
      <dl className="flex flex-col gap-1 font-description text-xs leading-4">
        <div className="flex items-center justify-between gap-2">
          <dt className="truncate text-semantic-v2-text-subtitle">This browser</dt>
          <dd className="flex shrink-0 items-center gap-1.5 text-semantic-v2-text-description">
            <StatusDot tone="success" />
            Online
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="truncate text-semantic-v2-text-subtitle">Terminal</dt>
          <dd className="flex shrink-0 items-center gap-1.5 text-semantic-v2-text-description">
            <StatusDot tone={terminal.tone} />
            {terminal.label}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function UserMenu({
  me,
  capabilities,
  compact = false,
  onSignOut,
  onNavigate,
}: {
  me: MeResponse;
  capabilities?: Capabilities;
  /** Avatar only, for the collapsed rail. */
  compact?: boolean;
  onSignOut: () => void;
  onNavigate?: () => void;
}) {
  const { theme, toggle } = useTheme();
  const name = me.user.display_name?.trim() || me.user.email;
  const line = me.numbers[0]?.e164 ? formatPhone(me.numbers[0].e164) : me.user.email;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account: ${name}`}
          className={cn(
            "flex min-w-0 items-center gap-2.5 text-left transition-colors duration-fast hover:bg-semantic-v2-fill-weak data-[state=open]:bg-semantic-v2-fill-weak",
            compact ? "rounded-full p-0.5" : "w-full rounded-fish-lg p-1.5",
            focusRing,
          )}
        >
          <Avatar size="32">
            <AvatarFallback className="bg-semantic-v2-fill-strong text-semantic-v2-text-title">
              {initialsOf(name) || "FL"}
            </AvatarFallback>
          </Avatar>
          {compact ? null : (
            <>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-body text-body-xs font-medium text-semantic-v2-text-title">
                  {name}
                </span>
                <span className="truncate font-description text-xs leading-4 text-semantic-v2-text-description">
                  {line}
                </span>
              </span>
              <ChevronsUpDown
                aria-hidden="true"
                className="size-icon-sm shrink-0 text-semantic-v2-text-helper"
              />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={compact ? "right" : "top"} align={compact ? "end" : "start"} className="w-[232px]">
        <DropdownMenuLabel>
          {me.user.email}
          {capabilities ? (
            <span className="block font-description text-xs font-normal leading-4 text-semantic-v2-text-description">
              {capabilities.deployment_mode === "cloud" ? "Hosted line" : "Self-hosted server"}
            </span>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          iconLeft={<Terminal />}
          onSelect={() => {
            onNavigate?.();
            navigateSite("/device");
          }}
        >
          Connect a terminal
        </DropdownMenuItem>
        <DropdownMenuItem iconLeft={theme === "dark" ? <Sun /> : <Moon />} onSelect={toggle}>
          {theme === "dark" ? "Light theme" : "Dark theme"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive iconLeft={<LogOut />} onSelect={onSignOut}>
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A question from the agent is the one thing that cannot wait, so it follows
 * the user to every screen until it is answered.
 */
function QuestionAlert({
  pending,
  contactName,
  className,
}: {
  pending: PendingConsult;
  contactName: string;
  className?: string;
}) {
  const now = useNow(1000);
  const remaining = consultExpiresAt(pending.consult) - now;
  return (
    <Button
      asChild
      variant="outline"
      size="36"
      className={cn("max-w-[min(460px,56vw)]", className)}
      iconLeft={<StatusDot tone="accent" live className="m-auto" />}
    >
      <Link to={`/calls/${pending.call.id}`} aria-label={`Your agent has a question, ${contactName}`}>
        <span className="sm:hidden">Question</span>
        <span className="max-sm:hidden">
          Your agent has a question ·{" "}
          {/* A long contact name is cut here, not by the button, which would clip descenders. */}
          <span className="inline-block max-w-[180px] truncate align-bottom">{contactName}</span>
        </span>
        {remaining > 0 ? (
          <span className="tabular-nums text-semantic-v2-text-description">
            {" "}
            · {formatClock(remaining)}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}

export interface ShellCrumb {
  label: string;
  to: string;
}

export function AppShell({
  me,
  capabilities,
  active,
  title,
  parent,
  currentCallId,
  onSignOut,
  children,
}: {
  me: MeResponse;
  capabilities?: Capabilities;
  active: NavKey | null;
  /** The page name shown in the top bar; it is the page's heading. */
  title: string;
  /** The section a page belongs to, shown before the title as a breadcrumb. */
  parent?: ShellCrumb;
  /** The call open on screen, if any; its own question is not repeated in the top bar. */
  currentCallId?: string | null;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const menuButton = useRef<HTMLButtonElement | null>(null);
  const { theme, toggle } = useTheme();
  const { liveCalls, pendingConsults } = useLiveCalls();
  const inbound = useInboundContext();
  const nameOf = useContactNames();

  const elsewhere = pendingConsults.find((pending) => pending.call.id !== currentCallId);
  const urgent = pendingConsults[0];
  const hasQuestion = pendingConsults.length > 0;

  const nav = (onNavigate?: () => void) => (
    <NavBody
      active={active}
      liveCount={liveCalls.length}
      hasQuestion={hasQuestion}
      dndOn={Boolean(inbound.data?.dnd_enabled)}
      needsVoice={!me.user.default_voice_id}
      onNavigate={onNavigate}
    />
  );
  const footer = (onNavigate?: () => void) => (
    <SidebarFooter className="flex-col items-stretch gap-3 border-t-0 px-2.5 pb-3 pt-2">
      <ReachableOn />
      <UserMenu me={me} capabilities={capabilities} onSignOut={onSignOut} onNavigate={onNavigate} />
    </SidebarFooter>
  );

  return (
    // Rail, top bar and page share one canvas: no divider between them, as in
    // the Fish Audio app. Structure comes from the white sheets pages draw.
    <div className="flex h-dvh overflow-hidden bg-semantic-v2-background-default text-semantic-v2-text-body">
      {/* The demo keeps its route in the URL fragment, so the skip link moves focus itself. */}
      <a
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-floating focus:rounded-full focus:bg-semantic-v2-elevated-strong focus:px-3 focus:py-1.5 focus:font-body focus:text-body-xs focus:font-medium focus:text-semantic-v2-text-title focus:shadow-semantic-v2-popover"
      >
        Skip to content
      </a>
      {/* Spoken when a question arrives, wherever the person is; the countdown is left out so it is said once. */}
      <p role="status" className="sr-only">
        {urgent
          ? `Your agent has a question on the call with ${callIdentity(urgent.call, nameOf).title}: ${urgent.consult.question}`
          : ""}
      </p>

      <div
        className={cn(
          "hidden h-full shrink-0 overflow-hidden transition-[width] duration-slow ease-snappy motion-reduce:transition-none md:block",
          collapsed ? "w-[52px]" : "w-56",
        )}
      >
        {collapsed ? (
          <IconRail
            active={active}
            liveCount={liveCalls.length}
            hasQuestion={hasQuestion}
            footer={<UserMenu compact me={me} capabilities={capabilities} onSignOut={onSignOut} />}
          />
        ) : (
          <Sidebar surface="canvas" itemVariant="subtle" className="w-56 border-r-0">
            <SidebarHeader className="h-[52px] px-3">
              <Link
                to="/calls"
                aria-label="Fish Line, by Fish Audio"
                className={cn("rounded-fish-md", focusRing)}
              >
                <BrandLockup />
              </Link>
            </SidebarHeader>
            {nav()}
            {footer()}
          </Sidebar>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[52px] shrink-0 items-center gap-3 py-2 pl-2 pr-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Button
              ref={menuButton}
              variant="ghost"
              size="36"
              iconOnly
              aria-label="Open navigation"
              className="md:hidden"
              onClick={() => setMenuOpen(true)}
            >
              <PanelLeft />
            </Button>
            <Button
              variant="ghost"
              size="36"
              iconOnly
              aria-label="Toggle sidebar"
              aria-expanded={!collapsed}
              className="max-md:hidden"
              onClick={() => setCollapsed((value) => !value)}
            >
              <PanelLeft
                className={cn(
                  "transition-transform duration-slow ease-snappy motion-reduce:transition-none",
                  collapsed && "rotate-180",
                )}
              />
            </Button>
            {/* The top bar title is the page heading; screens do not repeat it. */}
            <h1 className="flex min-w-0 items-center gap-2 font-heading text-sm font-medium leading-5 text-semantic-v2-text-title [font-feature-settings:'salt'_1,'liga'_0]">
              {parent ? (
                <>
                  <Link
                    to={parent.to}
                    className={cn(
                      "shrink-0 rounded-fish-xs text-semantic-v2-text-description transition-colors duration-fast hover:text-semantic-v2-text-title max-sm:hidden",
                      focusRing,
                    )}
                  >
                    {parent.label}
                  </Link>
                  <span
                    aria-hidden="true"
                    className="font-description font-normal text-semantic-v2-text-description max-sm:hidden"
                  >
                    /
                  </span>
                  <span className="min-w-0 truncate font-description font-normal">{title}</span>
                </>
              ) : (
                <span className="min-w-0 truncate">{title}</span>
              )}
            </h1>
            {isDemoMode() ? <SoftTag className="max-sm:hidden">Demo · sample data</SoftTag> : null}
            {/* A demo opened on the live site is left with a plain link: the page reloads without the flag. */}
            {isDemoMode() && !isDemoBuild() ? (
              <a
                href="/"
                className={cn(
                  "shrink-0 rounded-fish-xs font-description text-xs leading-4 text-semantic-v2-text-description underline underline-offset-2 hover:text-semantic-v2-text-title max-sm:hidden",
                  focusRing,
                )}
              >
                Exit demo
              </a>
            ) : null}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {elsewhere ? (
              <QuestionAlert
                pending={elsewhere}
                contactName={callIdentity(elsewhere.call, nameOf).title}
              />
            ) : null}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="36"
                  iconOnly
                  aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                  onClick={toggle}
                >
                  {theme === "dark" ? <Sun /> : <Moon />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{theme === "dark" ? "Light theme" : "Dark theme"}</TooltipContent>
            </Tooltip>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex min-h-0 flex-1 flex-col focus:outline-none">
          <ShellTitleContext.Provider value={parent ? parent.label : title}>
            {children}
          </ShellTitleContext.Provider>
        </main>
      </div>

      <Drawer open={menuOpen} onOpenChange={setMenuOpen}>
        <DrawerContent
          side="left"
          width="288px"
          withClose={false}
          className="overflow-hidden"
          // Opened from state rather than a trigger, so focus is handed back by hand.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            menuButton.current?.focus();
          }}
        >
          <DrawerTitle className="sr-only">Navigation</DrawerTitle>
          <Sidebar surface="canvas" itemVariant="subtle" className="w-full border-r-0">
            <SidebarHeader className="h-[52px] px-3">
              <BrandLockup />
            </SidebarHeader>
            {nav(() => setMenuOpen(false))}
            {footer(() => setMenuOpen(false))}
          </Sidebar>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
