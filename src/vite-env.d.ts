/// <reference types="vite/client" />

interface ImportMetaEnv {
	readonly VITE_CONFLUX_ESPACE_RPC_URL?: string
	readonly VITE_DA_ENTRANCE_ADDRESS?: string
	readonly VITE_DA_SIGNERS_ADDRESS?: string
	readonly VITE_DA_API_BASE?: string
}

interface ImportMeta {
	readonly env: ImportMetaEnv
}
