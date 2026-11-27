import { createFileRoute } from "@tanstack/react-router"
import { BlobDetailPage } from "../features/blobs/blob-detail-page"

type BlobSearch = {
	epoch?: string
	quorumId?: string
}

export const Route = createFileRoute("/blob/$dataRoot")({
	validateSearch: (search: Record<string, unknown>): BlobSearch => ({
		epoch: typeof search.epoch === "string" ? search.epoch : undefined,
		quorumId: typeof search.quorumId === "string" ? search.quorumId : undefined,
	}),
	component: function BlobDetailRoute() {
		const { dataRoot } = Route.useParams()
		const { epoch, quorumId } = Route.useSearch()
		return <BlobDetailPage dataRoot={dataRoot} epoch={epoch} quorumId={quorumId} />
	},
})
