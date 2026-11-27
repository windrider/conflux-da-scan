import { createFileRoute } from "@tanstack/react-router"
import { DA_EVENT_TYPES, type DaEventType } from "../da/types"
import { EventsPage } from "../features/events/events-page"

type EventsSearch = {
	page: number
	tab: DaEventType
	root?: string
}

export const Route = createFileRoute("/events")({
	validateSearch: (search: Record<string, unknown>): EventsSearch => {
		const tab = DA_EVENT_TYPES.includes(search.tab as DaEventType) ? (search.tab as DaEventType) : "DataUpload"
		const root = typeof search.root === "string" && search.root.trim() ? search.root.trim() : undefined
		return {
			page: Math.max(1, Number(search.page) || 1),
			tab,
			root,
		}
	},
	component: function EventsRoute() {
		const { page, tab, root } = Route.useSearch()
		return <EventsPage page={page} root={root} tab={tab} />
	},
})
