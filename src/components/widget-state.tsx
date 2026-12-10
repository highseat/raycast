import { Action, ActionPanel, Icon, Widget } from "@raycast/api"
import { showFailureToast, useCachedPromise } from "@raycast/utils"
import { useEffect } from "react"
import { APP_URL, highseat, isConnected } from "../lib/highseat"

type Fetcher<Args extends unknown[], Data> = (...args: Args) => Promise<Data>

/**
 * A widget's data, read only once a connection exists. A widget refreshes in the background, where
 * a sign-in would open the browser unasked, so without a connection it answers `connected: false`
 * and the card offers {@link ConnectAction} instead.
 */
export function useWidgetData<Args extends unknown[], Data>(
  key: string,
  fetcher: Fetcher<Args, Data>,
  args: Args,
  refreshSeconds?: number,
) {
  const { data, isLoading, error, revalidate } = useCachedPromise(
    async (_key: string, ...rest: Args) => {
      if (!(await isConnected())) return { connected: false as const }
      return { connected: true as const, value: await fetcher(...rest) }
    },
    [key, ...args],
    { keepPreviousData: true },
  )

  // Raycast keeps a visible widget running, so a live figure is read again while it stays on screen.
  useEffect(() => {
    if (!refreshSeconds) return
    const timer = setInterval(revalidate, refreshSeconds * 1000)
    return () => clearInterval(timer)
  }, [refreshSeconds, revalidate])

  return {
    isLoading,
    error,
    revalidate,
    connected: data?.connected,
    value: data?.connected ? data.value : undefined,
  }
}

interface ConnectActionProps {
  onConnect: () => void
}

/** Opens Highseat's consent page. A widget may start a sign-in only from an action the person picks. */
export function ConnectAction({ onConnect }: ConnectActionProps) {
  return (
    <Action
      title="Connect Highseat"
      icon={Icon.Plug}
      onAction={async () => {
        try {
          await highseat.authorize()
          onConnect()
        } catch (error) {
          await showFailureToast(error, { title: "Could not connect Highseat" })
        }
      }}
    />
  )
}

interface WidgetActionsProps {
  connected: boolean | undefined
  url?: string
  onRefresh: () => void
}

/** The card's own actions: connect when signed out, otherwise open the dashboard and refresh. */
export function WidgetActions({ connected, url = APP_URL, onRefresh }: WidgetActionsProps) {
  if (connected === false) {
    return (
      <ActionPanel>
        <ConnectAction onConnect={onRefresh} />
      </ActionPanel>
    )
  }

  return (
    <ActionPanel>
      <Action.OpenInBrowser title="Open Dashboard" url={url} />
      <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={onRefresh} />
    </ActionPanel>
  )
}

interface WidgetEmptyStateProps {
  connected: boolean | undefined
  error: Error | undefined
  isLoading: boolean
  /** The card's text when it is connected and loaded but has nothing to show. */
  empty: { title: string; subtitle?: string }
}

/** One empty state for every card: signed out, failed, or connected with nothing to show. */
export function WidgetEmptyState({ connected, error, isLoading, empty }: WidgetEmptyStateProps) {
  if (connected === false) {
    return <Widget.EmptyState title="Not connected" subtitle="Connect Highseat to see your sites here." />
  }
  if (error && !isLoading) return <Widget.EmptyState title="Could not load" subtitle={error.message} />
  return <Widget.EmptyState {...empty} />
}
