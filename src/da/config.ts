import { type Address, getAddress } from "viem"

const DEFAULT_ENTRANCE = "0x69AA042f255d3981A542C42DCAf68b8587FD6Db0"
const DEFAULT_SIGNERS = "0x1952e2B4844eb09c475E9A6487d002d71b46E8f9"

export const LOCAL_ESPACE_CHAIN_ID = 10

// 默认走同源代理（见 vite.config.ts / server/da-proxy.ts 的 /api/rpc），
// 这样远程开发、公网演示时浏览器都不必直连链的端口。
const SAME_ORIGIN_RPC = typeof window !== "undefined" ? `${window.location.origin}/api/rpc` : "http://127.0.0.1:8545"

// 构建产物会被别人打开：写死的 127.0.0.1/localhost 只会指向访问者自己的机器，
// 所以回环地址一律视为「未配置」，改走同源代理。
function resolveRpcUrl(): string {
	const configured = import.meta.env.VITE_CONFLUX_ESPACE_RPC_URL?.trim()
	if (!configured) return SAME_ORIGIN_RPC
	const isLoopback = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/i.test(configured)
	return isLoopback ? SAME_ORIGIN_RPC : configured
}

export const LOCAL_ESPACE_RPC_URL = resolveRpcUrl()

export const DA_ENTRANCE_ADDRESS = getAddress(
	(import.meta.env.VITE_DA_ENTRANCE_ADDRESS?.trim() || DEFAULT_ENTRANCE) as Address,
)
export const DA_SIGNERS_ADDRESS = getAddress(
	(import.meta.env.VITE_DA_SIGNERS_ADDRESS?.trim() || DEFAULT_SIGNERS) as Address,
)

export const DA_API_BASE = import.meta.env.VITE_DA_API_BASE?.trim() || "/api/da"

export const EPOCH_BLOCKS = 100
