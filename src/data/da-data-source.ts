import { type Address, createPublicClient, decodeEventLog, http, type Log, type PublicClient } from "viem"
import { daEntranceAbi } from "../da/abi/da-entrance"
import { daSignersAbi } from "../da/abi/da-signers"
import { DA_ENTRANCE_ADDRESS, DA_SIGNERS_ADDRESS, LOCAL_ESPACE_CHAIN_ID, LOCAL_ESPACE_RPC_URL } from "../da/config"
import type {
	ContractCheck,
	DaBlobRecord,
	DaEventRecord,
	DaEventStats,
	DaEventType,
	DaRewardRecord,
	DaSummary,
	EnvironmentCheck,
	Page,
} from "../da/types"
import { createLocalESpaceChain } from "../wallet/chains"
import { getProxyHealth } from "./da-client-api"

const EVENT_CHUNK_SIZE = 5_000n
const MIN_CHUNK_SIZE = 500n
const CHUNK_CONCURRENCY = 6

type EventFetcher = (fromBlock: bigint, toBlock: bigint) => Promise<readonly unknown[]>

function blobKey(dataRoot: string, epoch: bigint, quorumId: bigint): string {
	return `${dataRoot.toLowerCase()}:${epoch.toString()}:${quorumId.toString()}`
}

function statusOf(blob: Omit<DaBlobRecord, "status">): DaBlobRecord["status"] {
	if (blob.rewardCount > 0) return "rewarded"
	if (blob.verifiedBlock !== undefined) return "verified"
	return "uploaded"
}

/** 把十六进制字节码折算成字节数（不含 0x）。 */
function bytecodeSize(code: string | undefined): number {
	if (!code || code === "0x") return 0
	return Math.floor((code.length - 2) / 2)
}

export interface DaDataSource {
	sync(signal?: AbortSignal): Promise<void>
	getSummary(): Promise<DaSummary>
	listBlobs(page?: number, pageSize?: number): Promise<Page<DaBlobRecord>>
	getBlob(dataRoot: string, epoch?: bigint, quorumId?: bigint): Promise<DaBlobRecord | undefined>
	// 同一个 dataRoot 可能被多次提交，落在不同 epoch；恢复时需要逐个尝试。
	listBlobCandidates(dataRoot: string): Promise<DaBlobRecord[]>
	listRewards(page?: number, pageSize?: number): Promise<Page<DaRewardRecord>>
	/** 按事件类型分页列出原始链上事件（对应 parse_dataupload.py 等脚本）。 */
	listEvents(type: DaEventType, page?: number, pageSize?: number, dataRootFilter?: string): Promise<Page<DaEventRecord>>
	getEventStats(): Promise<DaEventStats>
	/** 对应「合约部署验证」与基础连通性自检。 */
	getEnvironment(): Promise<EnvironmentCheck>
}

export class LiveDaDataSource implements DaDataSource {
	private readonly client: PublicClient
	private blobs = new Map<string, DaBlobRecord>()
	private events: DaEventRecord[] = []
	private rewards: DaRewardRecord[] = []
	private latestBlock = 0n
	private clockEpoch = 0n
	private finalizedEpoch = 0n
	private synced = false
	private lastSyncedBlock: bigint | null = null

	constructor(rpcUrl = LOCAL_ESPACE_RPC_URL) {
		this.client = createPublicClient({
			chain: createLocalESpaceChain(rpcUrl),
			transport: http(rpcUrl),
		})
	}

	private async fetchRange(fetcher: EventFetcher, fromBlock: bigint, toBlock: bigint): Promise<readonly unknown[]> {
		try {
			return await fetcher(fromBlock, toBlock)
		} catch (error) {
			// RPC 对返回体积有上限（本地链报 Response is too big）：
			// 区间过大时二分重试，而不是让整次同步失败。
			if (toBlock - fromBlock <= MIN_CHUNK_SIZE) throw error
			const mid = fromBlock + (toBlock - fromBlock) / 2n
			const left = await this.fetchRange(fetcher, fromBlock, mid)
			const right = await this.fetchRange(fetcher, mid + 1n, toBlock)
			return [...left, ...right]
		}
	}

	private async collectLogs(fetcher: EventFetcher, fromBlock: bigint, toBlock: bigint): Promise<Log[]> {
		const logs: Log[] = []
		const ranges: Array<[bigint, bigint]> = []
		let cursor = fromBlock
		while (cursor <= toBlock) {
			const end = cursor + EVENT_CHUNK_SIZE - 1n
			const chunkEnd = end > toBlock ? toBlock : end
			ranges.push([cursor, chunkEnd])
			cursor = chunkEnd + 1n
		}

		// 冷启动时区间有上百个分片，串行请求会等几十秒。
		// 这里用小并发池并行拉取（保持结果顺序），演示时打开页面几乎不用等。
		const results: Log[][] = new Array(ranges.length)
		let next = 0
		const workers = Array.from({ length: Math.min(CHUNK_CONCURRENCY, ranges.length) }, async () => {
			while (true) {
				const index = next++
				if (index >= ranges.length) return
				const [from, to] = ranges[index]
				results[index] = (await this.fetchRange(fetcher, from, to)) as Log[]
			}
		})
		await Promise.all(workers)

		for (const chunk of results) {
			if (chunk?.length) logs.push(...chunk)
		}
		return logs
	}

	async sync(signal?: AbortSignal): Promise<void> {
		if (signal?.aborted) return

		const latestBlock = await this.client.getBlockNumber()
		const [clockEpoch, finalizedEpoch] = await Promise.all([
			this.client.readContract({
				address: DA_SIGNERS_ADDRESS,
				abi: daSignersAbi,
				functionName: "expectedEpoch",
			}),
			this.client.readContract({
				address: DA_SIGNERS_ADDRESS,
				abi: daSignersAbi,
				functionName: "lastFinalizedEpoch",
			}),
		])

		// 链被重建（down -v 后重新部署）时高度会回退，丢弃旧索引重新全量扫描。
		if (this.lastSyncedBlock !== null && latestBlock < this.lastSyncedBlock) {
			this.blobs = new Map()
			this.events = []
			this.rewards = []
			this.lastSyncedBlock = null
		}

		const fromBlock = this.lastSyncedBlock === null ? 0n : this.lastSyncedBlock + 1n

		if (fromBlock <= latestBlock) {
			const [uploads, verified, rewards] = await Promise.all([
				this.collectLogs(
					(from, to) =>
						this.client.getContractEvents({
							address: DA_ENTRANCE_ADDRESS,
							abi: daEntranceAbi,
							eventName: "DataUpload",
							fromBlock: from,
							toBlock: to,
						}),
					fromBlock,
					latestBlock,
				),
				this.collectLogs(
					(from, to) =>
						this.client.getContractEvents({
							address: DA_ENTRANCE_ADDRESS,
							abi: daEntranceAbi,
							eventName: "ErasureCommitmentVerified",
							fromBlock: from,
							toBlock: to,
						}),
					fromBlock,
					latestBlock,
				),
				this.collectLogs(
					(from, to) =>
						this.client.getContractEvents({
							address: DA_ENTRANCE_ADDRESS,
							abi: daEntranceAbi,
							eventName: "DAReward",
							fromBlock: from,
							toBlock: to,
						}),
					fromBlock,
					latestBlock,
				),
			])

			for (const log of [...uploads, ...verified, ...rewards]) {
				this.applyLog(log, this.blobs, this.rewards)
			}

			this.rewards.sort((a, b) => Number(b.blockNumber - a.blockNumber))
			this.events.sort((a, b) =>
				a.blockNumber === b.blockNumber ? b.logIndex - a.logIndex : Number(b.blockNumber - a.blockNumber),
			)
			this.lastSyncedBlock = latestBlock
		}

		this.latestBlock = latestBlock
		this.clockEpoch = clockEpoch
		this.finalizedEpoch = finalizedEpoch
		this.synced = true
	}

	private recordEvent(
		eventName: DaEventType,
		dataRoot: `0x${string}`,
		epoch: bigint,
		quorumId: bigint,
		log: Log,
		extra: Pick<DaEventRecord, "sampleRound" | "lineIndex" | "sublineIndex" | "beneficiary" | "reward"> = {},
	): void {
		this.events.push({
			eventName,
			dataRoot,
			epoch,
			quorumId,
			blockNumber: log.blockNumber ?? 0n,
			transactionHash: (log.transactionHash ?? "0x") as `0x${string}`,
			logIndex: log.logIndex ?? 0,
			...extra,
		})
	}

	private applyLog(log: Log, blobs: Map<string, DaBlobRecord>, rewards: DaRewardRecord[]): void {
		try {
			const decoded = decodeEventLog({
				abi: daEntranceAbi,
				data: log.data,
				topics: log.topics,
			})

			if (decoded.eventName === "DataUpload") {
				const dataRoot = decoded.args.dataRoot as `0x${string}`
				const epoch = decoded.args.epoch as bigint
				const quorumId = decoded.args.quorumId as bigint
				this.recordEvent("DataUpload", dataRoot, epoch, quorumId, log)
				const key = blobKey(dataRoot, epoch, quorumId)
				const prev = blobs.get(key)
				const next = {
					dataRoot,
					epoch,
					quorumId,
					uploadBlock: log.blockNumber ?? undefined,
					uploadTxHash: log.transactionHash ?? undefined,
					verifiedBlock: prev?.verifiedBlock,
					verifiedTxHash: prev?.verifiedTxHash,
					rewardCount: prev?.rewardCount ?? 0,
				}
				blobs.set(key, { ...next, status: statusOf(next) })
				return
			}

			if (decoded.eventName === "ErasureCommitmentVerified") {
				const dataRoot = decoded.args.dataRoot as `0x${string}`
				const epoch = decoded.args.epoch as bigint
				const quorumId = decoded.args.quorumId as bigint
				this.recordEvent("ErasureCommitmentVerified", dataRoot, epoch, quorumId, log)
				const key = blobKey(dataRoot, epoch, quorumId)
				const prev = blobs.get(key)
				const next = {
					dataRoot,
					epoch,
					quorumId,
					uploadBlock: prev?.uploadBlock,
					uploadTxHash: prev?.uploadTxHash,
					verifiedBlock: log.blockNumber ?? undefined,
					verifiedTxHash: log.transactionHash ?? undefined,
					rewardCount: prev?.rewardCount ?? 0,
				}
				blobs.set(key, { ...next, status: statusOf(next) })
				return
			}

			if (decoded.eventName === "DAReward") {
				const dataRoot = decoded.args.dataRoot as `0x${string}`
				const epoch = decoded.args.epoch as bigint
				const quorumId = decoded.args.quorumId as bigint
				this.recordEvent("DAReward", dataRoot, epoch, quorumId, log, {
					sampleRound: decoded.args.sampleRound as bigint,
					lineIndex: decoded.args.lineIndex as bigint,
					sublineIndex: decoded.args.sublineIndex as bigint,
					beneficiary: decoded.args.beneficiary as Address,
					reward: decoded.args.reward as bigint,
				})
				const key = blobKey(dataRoot, epoch, quorumId)
				const prev = blobs.get(key)
				const rewardCount = (prev?.rewardCount ?? 0) + 1
				const next = {
					dataRoot,
					epoch,
					quorumId,
					uploadBlock: prev?.uploadBlock,
					uploadTxHash: prev?.uploadTxHash,
					verifiedBlock: prev?.verifiedBlock,
					verifiedTxHash: prev?.verifiedTxHash,
					rewardCount,
				}
				blobs.set(key, { ...next, status: statusOf(next) })
				rewards.push({
					beneficiary: decoded.args.beneficiary as Address,
					sampleRound: decoded.args.sampleRound as bigint,
					epoch,
					quorumId,
					dataRoot,
					reward: decoded.args.reward as bigint,
					blockNumber: log.blockNumber ?? 0n,
					transactionHash: (log.transactionHash ?? "0x") as `0x${string}`,
				})
			}
		} catch {
			// Ignore undecodable logs from unrelated topics.
		}
	}

	private ensureSynced(): void {
		if (!this.synced) {
			throw new Error("DA index not synced yet")
		}
	}

	async getSummary(): Promise<DaSummary> {
		this.ensureSynced()
		const items = [...this.blobs.values()]
		const verifiedCount = items.filter((b) => b.verifiedBlock !== undefined).length
		return {
			latestBlock: this.latestBlock,
			clockEpoch: this.clockEpoch,
			finalizedEpoch: this.finalizedEpoch,
			uploadCount: items.length,
			verifiedCount,
			rewardCount: this.rewards.length,
			pendingVerifyCount: items.length - verifiedCount,
			uploadEvents: this.events.filter((e) => e.eventName === "DataUpload").length,
			verifiedEvents: this.events.filter((e) => e.eventName === "ErasureCommitmentVerified").length,
			rewardEvents: this.events.filter((e) => e.eventName === "DAReward").length,
		}
	}

	async listBlobs(page = 1, pageSize = 20): Promise<Page<DaBlobRecord>> {
		this.ensureSynced()
		const items = [...this.blobs.values()].sort((a, b) => {
			const ab = a.uploadBlock ?? a.verifiedBlock ?? 0n
			const bb = b.uploadBlock ?? b.verifiedBlock ?? 0n
			return Number(bb - ab)
		})
		const start = (page - 1) * pageSize
		return {
			items: items.slice(start, start + pageSize),
			page,
			pageSize,
			total: items.length,
		}
	}

	async getBlob(dataRoot: string, epoch?: bigint, quorumId?: bigint): Promise<DaBlobRecord | undefined> {
		this.ensureSynced()
		const normalized = dataRoot.toLowerCase()
		const matches = [...this.blobs.values()].filter((b) => b.dataRoot.toLowerCase() === normalized)
		if (epoch !== undefined && quorumId !== undefined) {
			return matches.find((b) => b.epoch === epoch && b.quorumId === quorumId)
		}
		// 同一份数据被多次提交会得到相同的 dataRoot，对应多个 epoch。
		// 恢复时最可能仍然可用的是最近的一次，所以默认返回最新的那条。
		return matches.sort((a, b) => (a.epoch === b.epoch ? 0 : a.epoch > b.epoch ? -1 : 1))[0]
	}

	async listBlobCandidates(dataRoot: string): Promise<DaBlobRecord[]> {
		this.ensureSynced()
		const normalized = dataRoot.toLowerCase()
		return [...this.blobs.values()]
			.filter((b) => b.dataRoot.toLowerCase() === normalized)
			.sort((a, b) => (a.epoch === b.epoch ? 0 : a.epoch > b.epoch ? -1 : 1))
	}

	async listRewards(page = 1, pageSize = 20): Promise<Page<DaRewardRecord>> {
		this.ensureSynced()
		const start = (page - 1) * pageSize
		return {
			items: this.rewards.slice(start, start + pageSize),
			page,
			pageSize,
			total: this.rewards.length,
		}
	}

	async listEvents(type: DaEventType, page = 1, pageSize = 20, dataRootFilter?: string): Promise<Page<DaEventRecord>> {
		this.ensureSynced()
		const needle = dataRootFilter?.trim().toLowerCase()
		const items = this.events.filter(
			(e) => e.eventName === type && (!needle || e.dataRoot.toLowerCase().includes(needle)),
		)
		const start = (page - 1) * pageSize
		return {
			items: items.slice(start, start + pageSize),
			page,
			pageSize,
			total: items.length,
		}
	}

	/**
	 * 只保留事件计数：事件按条统计，同一份数据被多次提交会出现在不同 epoch。
	 * DAReward 尤其如此：抽样是「每轮 × 每个数据单元」各记一条。
	 */
	async getEventStats(): Promise<DaEventStats> {
		this.ensureSynced()
		const uploads = this.events.filter((e) => e.eventName === "DataUpload")
		const verified = this.events.filter((e) => e.eventName === "ErasureCommitmentVerified")
		const rewards = this.events.filter((e) => e.eventName === "DAReward")

		return {
			uploadEvents: uploads.length,
			verifiedEvents: verified.length,
			rewardEvents: rewards.length,
			uniqueBlobs: this.blobs.size,
			rewardBlobs: new Set(rewards.map((e) => e.dataRoot.toLowerCase())).size,
			latestBlock: this.latestBlock,
		}
	}

	async getEnvironment(): Promise<EnvironmentCheck> {
		const [entranceCode, signersCode, chainId, latestBlock] = await Promise.all([
			this.client.getCode({ address: DA_ENTRANCE_ADDRESS }),
			this.client.getCode({ address: DA_SIGNERS_ADDRESS }),
			this.client.getChainId(),
			this.client.getBlockNumber(),
		])

		const contracts: ContractCheck[] = [
			{
				label: "DAEntrance",
				address: DA_ENTRANCE_ADDRESS,
				bytecodeBytes: bytecodeSize(entranceCode),
				// 测试口径：字节码非空且长度 > 100 bytes。
				deployed: bytecodeSize(entranceCode) > 100,
			},
			{
				label: "DASigners",
				address: DA_SIGNERS_ADDRESS,
				bytecodeBytes: bytecodeSize(signersCode),
				deployed: bytecodeSize(signersCode) > 100,
			},
		]

		let disperserOk = false
		let disperserTarget = "unknown"
		try {
			const health = await getProxyHealth()
			disperserOk = Boolean(health.ok)
			disperserTarget = health.disperser ?? "unknown"
		} catch {
			disperserOk = false
		}

		return {
			chainId,
			latestBlock,
			contracts,
			disperserOk,
			disperserTarget,
		}
	}
}

export function createLiveDaDataSource(): LiveDaDataSource {
	return new LiveDaDataSource()
}

// silence unused chain id export usage for docs / future wallet gating
void LOCAL_ESPACE_CHAIN_ID
