import { DA_API_BASE } from "../da/config"

export type DisperserBlobStatus =
	| "UNKNOWN"
	| "PROCESSING"
	| "CONFIRMED"
	| "FAILED"
	| "FINALIZED"
	| "INSUFFICIENT_SIGNATURES"

export interface DisperseResult {
	readonly requestId: string
	readonly status: DisperserBlobStatus
}

export interface BlobStatusResult {
	readonly status: DisperserBlobStatus
	readonly storageRoot?: string
	readonly epoch?: string
	readonly quorumId?: string
}

export interface RetrieveResult {
	readonly dataBase64: string
	readonly byteLength: number
}

async function parseJson<T>(response: Response): Promise<T> {
	const text = await response.text()
	let body: unknown
	try {
		body = text ? JSON.parse(text) : {}
	} catch {
		throw new Error(text || `HTTP ${response.status}`)
	}
	if (!response.ok) {
		const message =
			typeof body === "object" && body && "error" in body
				? String((body as { error: unknown }).error)
				: `HTTP ${response.status}`
		throw new Error(message)
	}
	return body as T
}

function bytesToBase64(bytes: Uint8Array): string {
	let binary = ""
	const chunk = 0x8000
	for (let i = 0; i < bytes.length; i += chunk) {
		binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
	}
	return btoa(binary)
}

export async function disperseBlob(bytes: Uint8Array): Promise<DisperseResult> {
	const response = await fetch(`${DA_API_BASE}/disperse`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			dataBase64: bytesToBase64(bytes),
		}),
	})
	return parseJson<DisperseResult>(response)
}

export async function getBlobStatus(requestId: string): Promise<BlobStatusResult> {
	const response = await fetch(`${DA_API_BASE}/status/${encodeURIComponent(requestId)}`)
	return parseJson<BlobStatusResult>(response)
}

export async function retrieveBlob(input: {
	storageRoot: string
	epoch: string | number | bigint
	quorumId: string | number | bigint
}): Promise<RetrieveResult> {
	const response = await fetch(`${DA_API_BASE}/retrieve`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			storageRoot: input.storageRoot,
			epoch: String(input.epoch),
			quorumId: String(input.quorumId),
		}),
	})
	return parseJson<RetrieveResult>(response)
}

export async function getProxyHealth(): Promise<{ ok: boolean; disperser: string }> {
	const response = await fetch(`${DA_API_BASE}/health`)
	return parseJson(response)
}

export interface ServiceStatus {
	readonly service: string
	readonly state: string
	readonly status: string
	readonly health: string
}

export interface ServiceCheckResult {
	readonly ok: boolean
	readonly services: readonly ServiceStatus[]
	readonly error?: string
}

export interface PortCheckResult {
	readonly port: number
	readonly ok: boolean
}

export interface PortsCheckResult {
	readonly ok: boolean
	readonly results: readonly PortCheckResult[]
	readonly error?: string
}

export interface DaNodeStatus {
	readonly id: string
	readonly service: string
	readonly state: string
	readonly health: string
	readonly status: string
}

export interface NodesResult {
	readonly ok: boolean
	readonly nodes: readonly DaNodeStatus[]
	readonly error?: string
}

async function getCheck<T>(path: string): Promise<T> {
	const response = await fetch(`${path}`)
	return parseJson<T>(response)
}

export function getServiceCheck(): Promise<ServiceCheckResult> {
	return getCheck<ServiceCheckResult>("/api/checks/services")
}

export function getPortCheck(): Promise<PortsCheckResult> {
	return getCheck<PortsCheckResult>("/api/checks/ports")
}

export function getNodes(): Promise<NodesResult> {
	return getCheck<NodesResult>("/api/nodes")
}

async function postNodeAction(id: string, action: "start" | "stop"): Promise<{ ok: boolean; output: string }> {
	const response = await fetch(`/api/nodes/${encodeURIComponent(id)}/${action}`, { method: "POST" })
	return parseJson<{ ok: boolean; output: string }>(response)
}

export function startNode(id: string): Promise<{ ok: boolean; output: string }> {
	return postNodeAction(id, "start")
}

export function stopNode(id: string): Promise<{ ok: boolean; output: string }> {
	return postNodeAction(id, "stop")
}

export interface RestartStep {
	readonly name: string
	readonly ok: boolean
	readonly output: string
}

export interface RestartResult {
	readonly ok: boolean
	readonly steps: readonly RestartStep[]
	readonly durationMs: number
}

/** 一键重启 DA 运行时（节点 / encoder / retriever 重建，disperser 重启）。 */
export async function restartEnvironment(): Promise<RestartResult> {
	const response = await fetch("/api/checks/restart", { method: "POST" })
	return parseJson<RestartResult>(response)
}
