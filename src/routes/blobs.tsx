import { createFileRoute } from "@tanstack/react-router"
import { BlobsPage } from "../features/blobs/blobs-page"

type BlobsSearch = {
	page: number
}

export const Route = createFileRoute("/blobs")({
	validateSearch: (search: Record<string, unknown>): BlobsSearch => ({
		page: Math.max(1, Number(search.page) || 1),
	}),
	component: function BlobsRoute() {
		const { page } = Route.useSearch()
		return <BlobsPage page={page} />
	},
})
