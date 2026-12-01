import { useDateTimeFormat, useTimeFormat } from "../timeFormat";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon, RefreshCwIcon, Settings2Icon } from "lucide-react";
import { useCollapsedUsageSections } from "../usageSections";
import { collectExternalUsageLinks, remainingPercent } from "@t3tools/shared/usageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import type { HostStateSnapshot } from "../../shared/bridge";
import { usageAccountName, accountWindows, groupOf, groupTitle, limitPresentations, perAccountRows, pooledAccount, soonestReset, usageGroups, usageNotices, type AccountRow, type AccountsDisplay, type UsageGroup } from "../../shared/usage";
import { meterResetLabel } from "../../shared/usageMeter";
import { ProviderIcon } from "./ProviderIcon";
import { useActions } from "../actions";
import { bridge } from "../bridge-client";

export function AccountUsage({ state, request, visible }: { readonly state: HostStateSnapshot; readonly request: { accountKey?: string } | null; readonly visible: boolean }) {
  const timeOptions = useTimeFormat();
  const { dateTime } = useDateTimeFormat();
  const details = useRef<HTMLDetailsElement>(null);
  const groups = useMemo(() => usageGroups(state), [state.environment, state.providers, state.usageLimitSources]);
  const [key, setKey] = useState<string>();
  const [open, setOpen] = useState(false);
  const run = useActions();
  useEffect(() => { void bridge.request("setUsagePanelOpen", { open: open && visible }).catch(() => undefined); }, [open, visible]);
  const [display, setDisplay] = useState<AccountsDisplay>(state.usagePanelAccounts ?? "pooled");
  useEffect(() => setDisplay(state.usagePanelAccounts ?? "pooled"), [state.usagePanelAccounts]);
  const [refreshing, setRefreshing] = useState(false);
  const [collapsed, setCollapsed] = useCollapsedUsageSections();
  useEffect(() => {
    if (!request || !details.current) return;
    // A status meter names an account or a provider; either opens its provider.
    setKey(request.accountKey ? groupOf(groups, request.accountKey)?.key ?? request.accountKey : undefined);
    details.current.open = true;
    details.current.querySelector<HTMLSelectElement>("select")?.focus();
  }, [request]);
  const group = groupOf(groups, key) ?? (groups.length === 1 ? groups[0] : undefined);
  const shownGroups = group ? [group] : groups;
  const overview = !group && groups.length > 1;
  const antigravity = shownGroups.find((entry) => entry.driver === "antigravity" && !entry.reporting.length);
  const pairedMachine = state.activeThreadId ? state.remoteSession?.environmentId : state.draft.environmentId;
  const historyVersion = antigravity && open && visible && !pairedMachine ? state.usageRefreshRevision ?? 0 : undefined;
  const environmentId = state.environment?.environmentId;
  const [history, setHistory] = useState<{ environmentId: string | undefined; tokens: number | null }>();
  useEffect(() => {
    if (historyVersion === undefined) return;
    let current = true;
    void bridge.request<number | null>("recordedAntigravityTokens").then((tokens) => {
      if (current) setHistory({ environmentId, tokens });
    }).catch(() => undefined);
    return () => { current = false; };
  }, [environmentId, historyVersion]);
  const now = Date.now();
  const account = group ? pooledAccount(group, now) : undefined;
  const checkedAt = account?.limits.checkedAt;
  const notices = usageNotices(state, group?.driver);
  const links = collectExternalUsageLinks(limitPresentations(state));
  const chooseDisplay = (value: AccountsDisplay) => { setDisplay(value); void run("setUsagePanelAccounts", { value }); };
  // Two lines at most: value and reset share one, the bar owns the other, and an unreported window keeps only its label.
  const limit = (group: UsageGroup, accountLabel: string, window: ServerProviderUsageWindow | null, label: string) => {
    const reset = window ? meterResetLabel(window.resetsAt, now) : "";
    const first = group.reporting.length > 1 && window ? soonestReset(group, window, now) : undefined;
    const resetTitle = window ? [formatResetsIn(window, now), first ? `soonest: ${usageAccountName(first)}` : ""].filter(Boolean).join(" · ") : "";
    const heading = <><span>{label}</span>{window
      ? <span className="account-limit-value"><span>{remainingPercent(window)}% left</span>{reset ? <small title={resetTitle || undefined}>{reset}</small> : null}</span>
      : <span className="account-limit-missing" title="This account does not report usage">unavailable</span>}</>;
    const bar = window ? <div className="account-limit-bar" role="meter" aria-label={`${accountLabel} ${label} remaining`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={remainingPercent(window)}><i style={{ width: `${remainingPercent(window)}%` }} /></div> : null;
    return <div className="account-limit" key={window?.id ?? label}><div>{heading}</div>{bar}</div>;
  };
  /** One usage window that folds to its title line; only offered when the provider reports more than one window. */
  const fold = (group: UsageGroup, label: string, key: string, heading: (open: boolean) => ReactNode, body: ReactNode) => {
    const id = `${group.key}:${label}`, open = !collapsed.has(id);
    return <details className="account-limit account-limit-group" key={key} open={open} onToggle={(event) => setCollapsed(id, !event.currentTarget.open)}>
      <summary>{open ? <ChevronDownIcon size={11} /> : <ChevronRightIcon size={11} />}{heading(open)}</summary>{body}</details>;
  };
  // Every account gets the same bar length and slot in each window, so a column reads as one account.
  // Folded, a window's title keeps the lowest remaining share across accounts in view.
  const accountRows = (row: AccountRow, group: UsageGroup, foldable: boolean) => {
    const remaining = row.columns.flatMap(({ window }) => window ? [remainingPercent(window)] : []);
    const body = <div className="account-limit-accounts">{row.columns.map(({ account, window }) => {
      const name = usageAccountName(account);
      const reset = window ? meterResetLabel(window.resetsAt, now) : "";
      const title = window ? [`${name} · ${remainingPercent(window)}% left`, formatResetsIn(window, now)].filter(Boolean).join(" · ") : `${name} · not reported`;
      return <div className="account-limit-account" key={account.key} title={title}>
        <div className="account-limit-bar" role="meter" aria-label={`${name} ${row.label} remaining`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={window ? remainingPercent(window) : undefined}>{window ? <i style={{ width: `${remainingPercent(window)}%` }} /> : null}</div>
        <span className="account-limit-value">{window ? <>{remainingPercent(window)}%{reset ? <small>{reset}</small> : null}</> : <span className="account-limit-missing">—</span>}</span>
      </div>;
    })}</div>;
    const heading = (open: boolean) => <><span>{row.label}</span>{!open && remaining.length ? <span className="account-limit-value" title="Lowest remaining across accounts">lowest {Math.min(...remaining)}%</span> : null}</>;
    return foldable ? fold(group, row.label, row.window?.id ?? row.label, heading, body) : <div className="account-limit" key={row.window?.id ?? row.label}><div>{heading(true)}</div>{body}</div>;
  };
  const renderLimits = (entry: UsageGroup) => {
    const pooled = pooledAccount(entry, now), rows = accountWindows(pooled);
    if (display === "perAccount" && entry.reporting.length > 1) {
      const foldable = rows.filter((row) => row.window).length > 1;
      return perAccountRows(entry, now).map((row) => accountRows(row, entry, foldable));
    }
    return rows.map((row) => limit(entry, pooled.label, row.window, row.label));
  };
  const updated = (value: string | undefined) => value ? <>Updated <time dateTime={value} title={dateTime(new Date(value))}>{new Date(value).toLocaleTimeString(undefined, timeOptions)}</time></> : "No update reported";
  const status = <small role="status">{refreshing ? "Refreshing limits…" : updated(checkedAt)}</small>;
  const renderAntigravityNote = (entry: UsageGroup) => {
    if (entry.driver !== "antigravity" || entry.reporting.length) return null;
    const available = state.providers.some((provider) => provider.driver === entry.driver && provider.enabled && provider.installed);
    const tokens = !pairedMachine && history?.environmentId === environmentId ? history?.tokens : null;
    return <>{!notices.some((notice) => /^Antigravity:/i.test(notice)) ? <p className="usage-notice">{available ? "T3 Code has not reported Antigravity quota figures." : "Set up Antigravity in T3 Code’s provider settings."}</p> : null}
      {tokens != null ? <p className="account-plan subtle">{tokens.toLocaleString()} recorded tokens · last 7 days (UTC)</p> : null}</>;
  };
  return <details className="account-usage" ref={details} onToggle={(event) => { if (event.target === event.currentTarget) setOpen(event.currentTarget.open); }}>
    <summary><ChevronDownIcon size={12} /><strong>ACCOUNT & USAGE</strong></summary>
    <div className="account-usage-body">
      {groups.length ? <div className="usage-account-choice">{group ? <ProviderIcon brand={group.brand} /> : null}<select aria-label="Usage provider" value={group?.key ?? "all"} onChange={(event) => setKey(event.target.value)}>
        {groups.length > 1 ? <option value="all">All providers</option> : null}
        {groups.map((group) => <option value={group.key} key={group.key}>{groupTitle(group)}</option>)}</select>
        {shownGroups.some((entry) => entry.reporting.length > 1) ? <select className="usage-display-choice" aria-label="Multiple accounts" title="How to show several accounts" value={display} onChange={(event) => chooseDisplay(event.target.value as AccountsDisplay)}><option value="pooled">Pooled</option><option value="perAccount">Per account</option></select> : null}
      </div> : null}
      <div className="account-usage-update">{group?.source ? <small className="account-source" title={group.source}>{group.source}</small> : null}{overview ? (refreshing ? status : null) : group?.plan ? null : status}
        <button className="icon-button" aria-label="Refresh usage" title="Refresh usage" disabled={refreshing} onClick={() => { setRefreshing(true); void run("refreshUsage").finally(() => setRefreshing(false)); }}><RefreshCwIcon size={13} /></button><button className="icon-button" aria-label="Status meters" title="Status meters" onClick={() => { void run("configureUsage"); }}><Settings2Icon size={13} /></button></div>
      {group?.plan ? <div className="account-plan subtle"><p>{group.plan}</p>{status}</div> : null}
      {overview ? shownGroups.map((entry) => <section className="account-provider-group" key={entry.key} aria-label={entry.label}>
        <div className="account-provider-heading"><ProviderIcon brand={entry.brand} /><strong>{groupTitle(entry)}</strong></div>
        <div className="account-plan subtle"><p>{[entry.plan, entry.source].filter(Boolean).join(" · ")}</p><small>{updated(pooledAccount(entry, now).limits.checkedAt)}</small></div>
        {renderLimits(entry)}{renderAntigravityNote(entry)}
      </section>) : group ? <>{renderLimits(group)}{renderAntigravityNote(group)}</> : <p className="subtle">No provider accounts reported yet.</p>}
      {notices.map((notice) => <p className="usage-notice" key={notice}>{notice}</p>)}
      {links.map((link) => <button key={link.url} className="text-button provider-usage-link" onClick={() => { void run("openLink", { href: link.url }); }}>{link.label}</button>)}
    </div>
  </details>;
}
