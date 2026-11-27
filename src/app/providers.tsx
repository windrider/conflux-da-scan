import { type QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createContext, type ReactNode, useContext } from "react"
import type { DaDataSource } from "../data/da-data-source"
import { queryClient as defaultQueryClient } from "./query-client"

const DaDataSourceContext = createContext<DaDataSource | null>(null)

export interface AppProvidersProps {
	readonly children: ReactNode
	readonly dataSource: DaDataSource
	readonly queryClient?: QueryClient
}

export function AppProviders({ children, dataSource, queryClient = defaultQueryClient }: AppProvidersProps) {
	return (
		<QueryClientProvider client={queryClient}>
			<DaDataSourceContext value={dataSource}>{children}</DaDataSourceContext>
		</QueryClientProvider>
	)
}

export function useDaDataSource(): DaDataSource {
	const dataSource = useContext(DaDataSourceContext)
	if (!dataSource) {
		throw new Error("useDaDataSource must be used within AppProviders")
	}
	return dataSource
}
