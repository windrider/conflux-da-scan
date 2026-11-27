export type BlobLifecycleStatus = "uploaded" | "verified" | "rewarded"

/** 对应测试流程里的三类可查询链上事件。 */
export type DaEventType = "DataUpload" | "ErasureCommitmentVerified" | "DAReward"

export const DA_EVENT_TYPES: readonly DaEventType[] = ["DataUpload", "ErasureCommitmentVerified", "DAReward"]

export interface DaBlobRecord {
	readonly dataRoot: `0x${string}`
	readonly epoch: bigint
	readonly quorumId: bigint
	readonly uploadBlock?: bigint
	readonly uploadTxHash?: `0x${string}`
	readonly verifiedBlock?: bigint
	readonly verifiedTxHash?: `0x${string}`
	readonly rewardCount: number
	readonly status: BlobLifecycleStatus
}

/**
 * 单条链上事件。测试流程（parse_dataupload.py / parse_erasure_verified.py）统计的是
 * 事件条数而非唯一 blob 数，所以这里保留逐条记录，不做聚合。
 */
export interface DaEventRecord {
	readonly eventName: DaEventType
	readonly dataRoot: `0x${string}`
	readonly epoch: bigint
	readonly quorumId: bigint
	readonly blockNumber: bigint
	readonly transactionHash: `0x${string}`
	readonly logIndex: number
	/** 仅 DAReward：抽样是按「轮次 × 数据单元」逐条上链的，这些字段用来解释条数。 */
	readonly sampleRound?: bigint
	readonly lineIndex?: bigint
	readonly sublineIndex?: bigint
	readonly beneficiary?: `0x${string}`
	readonly reward?: bigint
}

export interface DaEventStats {
	readonly uploadEvents: number
	readonly verifiedEvents: number
	readonly rewardEvents: number
	/** 唯一 (dataRoot, epoch, quorumId) 数，用于说明「事件数 ≠ blob 数」。 */
	readonly uniqueBlobs: number
	/** DAReward 覆盖的唯一 Blob 数：奖励事件按抽样逐条计，远多于 Blob 数。 */
	readonly rewardBlobs: number
	readonly latestBlock: bigint
}

export interface DaRewardRecord {
	readonly beneficiary: `0x${string}`
	readonly sampleRound: bigint
	readonly epoch: bigint
	readonly quorumId: bigint
	readonly dataRoot: `0x${string}`
	readonly reward: bigint
	readonly blockNumber: bigint
	readonly transactionHash: `0x${string}`
}

export interface DaSummary {
	readonly latestBlock: bigint
	readonly clockEpoch: bigint
	readonly finalizedEpoch: bigint
	readonly uploadCount: number
	readonly verifiedCount: number
	readonly rewardCount: number
	readonly pendingVerifyCount: number
	/** 原始事件条数（与 uploadCount 的区别：同一 blob 可能被提交多次）。 */
	readonly uploadEvents: number
	readonly verifiedEvents: number
	readonly rewardEvents: number
}

/** 合约部署验证（对应测试项「数据有效性证明合约部署验证」）。 */
export interface ContractCheck {
	readonly label: string
	readonly address: `0x${string}`
	readonly bytecodeBytes: number
	readonly deployed: boolean
}

export interface EnvironmentCheck {
	readonly chainId: number
	readonly latestBlock: bigint
	readonly contracts: readonly ContractCheck[]
	readonly disperserOk: boolean
	readonly disperserTarget: string
}

export interface Page<T> {
	readonly items: readonly T[]
	readonly page: number
	readonly pageSize: number
	readonly total: number
}
