/**
 * 已提交数据的本地记录。
 *
 * disperse 返回的 storageRoot 只存在于那一次请求的响应里，一旦离开「提交数据」页
 * 就再也看不到了；而恢复数据恰恰只需要这串 root。这里把它存在 localStorage，
 * 页面来回切换后仍能查到「我提交过什么」。
 */

const STORAGE_KEY = "conflux-da-scan:submissions:v1"
const MAX_ENTRIES = 20

export interface SubmissionRecord {
	readonly storageRoot: `0x${string}`
	readonly epoch: string
	readonly quorumId: string
	readonly requestId: string
	readonly byteLength: number
	readonly createdAt: number
}

function isRecord(value: unknown): value is SubmissionRecord {
	if (typeof value !== "object" || value === null) return false
	const record = value as Record<string, unknown>
	return (
		typeof record.storageRoot === "string" &&
		typeof record.epoch === "string" &&
		typeof record.quorumId === "string" &&
		typeof record.requestId === "string" &&
		typeof record.byteLength === "number" &&
		typeof record.createdAt === "number"
	)
}

export function loadSubmissions(): SubmissionRecord[] {
	try {
		const raw = localStorage.getItem(STORAGE_KEY)
		if (!raw) return []
		const parsed: unknown = JSON.parse(raw)
		if (!Array.isArray(parsed)) return []
		return parsed.filter(isRecord)
	} catch {
		// localStorage 被禁用、或内容被手工改坏：当作没有历史记录。
		return []
	}
}

function persist(records: readonly SubmissionRecord[]): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
	} catch {
		// 隐私模式 / 配额满时静默失败，不影响提交流程本身。
	}
}

/** 同一个 root 可能被多次提交，按 root + epoch + quorum 去重，最新的排在最前。 */
export function saveSubmission(record: SubmissionRecord): SubmissionRecord[] {
	const key = (item: SubmissionRecord) => `${item.storageRoot.toLowerCase()}:${item.epoch}:${item.quorumId}`
	const next = [record, ...loadSubmissions().filter((item) => key(item) !== key(record))].slice(0, MAX_ENTRIES)
	persist(next)
	return next
}

export function removeSubmission(record: SubmissionRecord): SubmissionRecord[] {
	const key = `${record.storageRoot.toLowerCase()}:${record.epoch}:${record.quorumId}`
	const next = loadSubmissions().filter(
		(item) => `${item.storageRoot.toLowerCase()}:${item.epoch}:${item.quorumId}` !== key,
	)
	persist(next)
	return next
}

export function clearSubmissions(): void {
	persist([])
}
