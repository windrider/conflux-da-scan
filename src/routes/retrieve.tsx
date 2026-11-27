import { createFileRoute } from "@tanstack/react-router"
import { RetrievePage } from "../features/retrieve/retrieve-page"

type RetrieveSearch = {
	storageRoot?: string
}

export const Route = createFileRoute("/retrieve")({
	validateSearch: (search: Record<string, unknown>): RetrieveSearch => ({
		storageRoot: typeof search.storageRoot === "string" ? search.storageRoot : undefined,
	}),
	component: function RetrieveRoute() {
		const search = Route.useSearch()
		return <RetrievePage initialStorageRoot={search.storageRoot} key={search.storageRoot ?? ""} />
	},
})
