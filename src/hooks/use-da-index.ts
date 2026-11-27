import { useQuery } from "@tanstack/react-query"
import { useDaDataSource } from "../app/providers"
import type { DaEventType } from "../da/types"
import { createDaQueries } from "../data/queries"

export function useDaSync() {
	const dataSource = useDaDataSource()
	const queries = createDaQueries(dataSource)
	const sync = useQuery({
		...queries.sync(),
		refetchInterval: 15_000,
	})
	return { dataSource, queries, sync }
}

export function useDaSummary() {
	const { queries, sync } = useDaSync()
	return useQuery({
		...queries.summary(),
		enabled: sync.isSuccess,
	})
}

export function useDaBlobs(page: number, pageSize = 20) {
	const { queries, sync } = useDaSync()
	return useQuery({
		...queries.blobs(page, pageSize),
		enabled: sync.isSuccess,
	})
}

export function useDaBlob(dataRoot: string, epoch?: string, quorumId?: string) {
	const { queries, sync } = useDaSync()
	return useQuery({
		...queries.blob(dataRoot, epoch, quorumId),
		enabled: sync.isSuccess && Boolean(dataRoot),
	})
}

export function useDaBlobCandidates(dataRoot: string) {
	const { queries, sync } = useDaSync()
	return useQuery({
		...queries.blobCandidates(dataRoot),
		enabled: sync.isSuccess && Boolean(dataRoot),
	})
}

export function useDaEvents(type: DaEventType, page: number, pageSize = 20, dataRootFilter?: string) {
	const { queries, sync } = useDaSync()
	return useQuery({
		...queries.events(type, page, pageSize, dataRootFilter),
		enabled: sync.isSuccess,
	})
}

export function useDaEventStats() {
	const { queries, sync } = useDaSync()
	return useQuery({
		...queries.eventStats(),
		enabled: sync.isSuccess,
	})
}

export function useDaEnvironment() {
	const dataSource = useDaDataSource()
	const queries = createDaQueries(dataSource)
	return useQuery({
		...queries.environment(),
		enabled: true,
		refetchInterval: 30_000,
	})
}
