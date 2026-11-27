import type { DaEventType } from "../da/types"
import type { DaDataSource } from "./da-data-source"

export function createDaQueries(dataSource: DaDataSource) {
	return {
		sync: () => ({
			queryKey: ["da", "sync"] as const,
			queryFn: async () => {
				await dataSource.sync()
				return true
			},
		}),
		summary: () => ({
			queryKey: ["da", "summary"] as const,
			queryFn: () => dataSource.getSummary(),
			enabled: false as boolean,
		}),
		blobs: (page: number, pageSize = 20) => ({
			queryKey: ["da", "blobs", page, pageSize] as const,
			queryFn: () => dataSource.listBlobs(page, pageSize),
			enabled: false as boolean,
		}),
		blob: (dataRoot: string, epoch?: string, quorumId?: string) => ({
			queryKey: ["da", "blob", dataRoot, epoch, quorumId] as const,
			queryFn: () =>
				dataSource.getBlob(
					dataRoot,
					epoch !== undefined ? BigInt(epoch) : undefined,
					quorumId !== undefined ? BigInt(quorumId) : undefined,
				),
			enabled: false as boolean,
		}),
		blobCandidates: (dataRoot: string) => ({
			queryKey: ["da", "blob-candidates", dataRoot] as const,
			queryFn: () => dataSource.listBlobCandidates(dataRoot),
			enabled: false as boolean,
		}),
		events: (type: DaEventType, page: number, pageSize = 20, dataRootFilter?: string) => ({
			queryKey: ["da", "events", type, page, pageSize, dataRootFilter ?? ""] as const,
			queryFn: () => dataSource.listEvents(type, page, pageSize, dataRootFilter),
			enabled: false as boolean,
		}),
		eventStats: () => ({
			queryKey: ["da", "event-stats"] as const,
			queryFn: () => dataSource.getEventStats(),
			enabled: false as boolean,
		}),
		environment: () => ({
			queryKey: ["da", "environment"] as const,
			queryFn: () => dataSource.getEnvironment(),
			enabled: false as boolean,
		}),
	}
}

export type DaQueries = ReturnType<typeof createDaQueries>
