import { execFile } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import cors from "cors"
import express from "express"

const execFileAsync = promisify(execFile)

const require = createRequire(import.meta.url)
const grpc = require("@grpc/grpc-js") as typeof import("@grpc/grpc-js")
const protoLoader = require("@grpc/proto-loader") as typeof import("@grpc/proto-loader")

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const protoPath = path.resolve(__dirname, "../proto/disperser.proto")
const disperserUrl = process.env.DA_DISPERSER_GRPC_URL || "127.0.0.1:51001"
const port = Number(process.env.DA_PROXY_PORT || 8787)
const bindAddress = process.env.DA_BIND || "127.0.0.1"
const rpcUrl = process.env.DA_RPC_URL || "http://127.0.0.1:8545"
// 演示模式：直接托管 vite build 产物，一个进程同时提供页面和接口。
const distDir = path.resolve(__dirname, "../dist")
const serveDist = process.env.DA_SERVE_DIST === "1" && fs.existsSync(distDir)

// 「环境自检」页的按钮会在这里执行固定的 docker / nc 命令。
// 命令全部写死、不接受用户输入；不需要时可用 DA_ALLOW_CHECKS=0 关闭。
const composeDir = process.env.DA_COMPOSE_DIR || path.resolve(__dirname, "../../conflux-da-integration")
const checksEnabled = process.env.DA_ALLOW_CHECKS !== "0"
const DA_NODE_PORTS = [34001, 34002, 34003] as const
const RETRIEVER_PORT = 34005

const packageDefinition = protoLoader.loadSync(protoPath, {
	keepCase: false,
	longs: String,
	enums: String,
	defaults: true,
	oneofs: true,
})

const loaded = grpc.loadPackageDefinition(packageDefinition) as unknown as {
	disperser: {
		Disperser: new (
			address: string,
			creds: unknown,
		) => {
			DisperseBlob: (
				req: { data: Buffer },
				cb: (err: Error | null, res: { result: string; requestId: Buffer }) => void,
			) => void
			GetBlobStatus: (
				req: { requestId: Buffer },
				cb: (
					err: Error | null,
					res: {
						status: string
						info?: { blobHeader?: { storageRoot?: Buffer; epoch?: string; quorumId?: string } }
					},
				) => void,
			) => void
			RetrieveBlob: (
				req: { storageRoot: Buffer; epoch: string | number; quorumId: string | number },
				cb: (err: Error | null, res: { data: Buffer }) => void,
			) => void
		}
	}
}

const client = new loaded.disperser.Disperser(disperserUrl, grpc.credentials.createInsecure())

function hexToBuffer(hex: string): Buffer {
	const normalized = hex.startsWith("0x") ? hex.slice(2) : hex
	if (!/^[0-9a-fA-F]*$/.test(normalized) || normalized.length % 2 !== 0) {
		throw new Error(`Invalid hex: ${hex}`)
	}
	return Buffer.from(normalized, "hex")
}

function bufferToHex(buf: Buffer | Uint8Array | undefined): string | undefined {
	if (!buf) return undefined
	return `0x${Buffer.from(buf).toString("hex")}`
}

const app = express()
app.use(cors())

// 生产模式下没有 Vite，链上 JSON-RPC 也要由这个进程转发，浏览器只认一个端口。
// 手工收集请求体：express.json/raw 在这类「原样转发」场景容易把 body 提前消费掉。
app.use("/api/rpc", (req, res) => {
	const chunks: Buffer[] = []
	req.on("data", (chunk: Buffer) => chunks.push(chunk))
	req.on("end", () => {
		void (async () => {
			try {
				const body = Buffer.concat(chunks)
				const upstream = await fetch(rpcUrl, {
					method: req.method,
					headers: {
						"content-type": String(req.headers["content-type"] || "application/json"),
					},
					body: ["GET", "HEAD"].includes(req.method) || body.length === 0 ? undefined : body,
				})
				res.status(upstream.status)
				res.setHeader("content-type", upstream.headers.get("content-type") || "application/json")
				res.send(Buffer.from(await upstream.arrayBuffer()))
			} catch (error) {
				res.status(502).json({ error: error instanceof Error ? error.message : "rpc upstream failed" })
			}
		})()
	})
})

app.use(express.json({ limit: "40mb" }))

app.get("/api/da/health", (_req, res) => {
	res.json({ ok: true, disperser: disperserUrl, mode: serveDist ? "static" : "proxy-only" })
})

app.post("/api/da/disperse", (req, res) => {
	const dataBase64 = req.body?.dataBase64
	if (typeof dataBase64 !== "string" || dataBase64.length === 0) {
		res.status(400).json({ error: "dataBase64 is required" })
		return
	}
	let data: Buffer
	try {
		data = Buffer.from(dataBase64, "base64")
	} catch {
		res.status(400).json({ error: "invalid dataBase64" })
		return
	}

	client.DisperseBlob({ data }, (err, reply) => {
		if (err) {
			res.status(502).json({ error: err.message })
			return
		}
		res.json({
			requestId: bufferToHex(reply.requestId),
			status: reply.result,
		})
	})
})

app.get("/api/da/status/:requestId", (req, res) => {
	let requestId: Buffer
	try {
		requestId = hexToBuffer(req.params.requestId)
	} catch (error) {
		res.status(400).json({ error: error instanceof Error ? error.message : "invalid requestId" })
		return
	}

	client.GetBlobStatus({ requestId }, (err, reply) => {
		if (err) {
			res.status(502).json({ error: err.message })
			return
		}
		const header = reply.info?.blobHeader
		res.json({
			status: reply.status,
			storageRoot: bufferToHex(header?.storageRoot),
			epoch: header?.epoch,
			quorumId: header?.quorumId,
		})
	})
})

app.post("/api/da/retrieve", (req, res) => {
	const { storageRoot, epoch, quorumId } = req.body ?? {}
	if (typeof storageRoot !== "string" || epoch === undefined || quorumId === undefined) {
		res.status(400).json({ error: "storageRoot, epoch, quorumId are required" })
		return
	}

	let root: Buffer
	try {
		root = hexToBuffer(storageRoot)
	} catch (error) {
		res.status(400).json({ error: error instanceof Error ? error.message : "invalid storageRoot" })
		return
	}

	client.RetrieveBlob(
		{
			storageRoot: root,
			epoch: String(epoch),
			quorumId: String(quorumId),
		},
		(err, reply) => {
			if (err) {
				res.status(502).json({ error: err.message })
				return
			}
			res.json({
				dataBase64: Buffer.from(reply.data).toString("base64"),
				byteLength: reply.data.length,
			})
		},
	)
})

// ---------------- 环境自检（按钮触发，服务端执行固定命令） ----------------

interface CommandResult {
	readonly code: number
	readonly stdout: string
	readonly stderr: string
}

async function runCommand(
	cmd: string,
	args: readonly string[],
	extraEnv: Record<string, string> = {},
	timeoutMs = 30_000,
): Promise<CommandResult> {
	try {
		const { stdout, stderr } = await execFileAsync(cmd, [...args], {
			cwd: composeDir,
			env: { ...process.env, ...extraEnv },
			timeout: timeoutMs,
			maxBuffer: 8 * 1024 * 1024,
		})
		return { code: 0, stdout, stderr }
	} catch (error) {
		const failure = error as {
			code?: number | string
			stdout?: string
			stderr?: string
			message?: string
			killed?: boolean
		}
		const timedOut = failure.killed === true
		return {
			code: typeof failure.code === "number" ? failure.code : 1,
			stdout: failure.stdout ?? "",
			stderr:
				(timedOut ? `命令超时（${Math.round(timeoutMs / 1000)}s）\n` : "") + (failure.stderr || failure.message || ""),
		}
	}
}

function requireChecks(_req: express.Request, res: express.Response, next: express.NextFunction): void {
	if (!checksEnabled) {
		res.status(403).json({ error: "环境自检接口已关闭（DA_ALLOW_CHECKS=0）" })
		return
	}
	next()
}

/** 各容器状态，等价于 docker compose ps。 */
app.get("/api/checks/services", requireChecks, async (_req, res) => {
	const result = await runCommand("docker", ["compose", "ps", "--format", "json"], {}, 25_000)
	const services = result.stdout
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean)
		.flatMap((line) => {
			try {
				const raw = JSON.parse(line) as Record<string, string>
				return [
					{
						service: raw.Service ?? raw.Name ?? "unknown",
						state: raw.State ?? "",
						status: raw.Status ?? "",
						health: raw.Health ?? "",
					},
				]
			} catch {
				return []
			}
		})
	res.json({
		ok: result.code === 0,
		services,
		error: result.code === 0 ? undefined : result.stderr.trim(),
	})
})

/** DA 节点与 retriever 端口连通性（在共享网络命名空间的容器内执行 nc）。 */
app.get("/api/checks/ports", requireChecks, async (_req, res) => {
	const ports = [...DA_NODE_PORTS, RETRIEVER_PORT]
	const script = `for p in ${ports.join(" ")}; do if nc -z -w 2 127.0.0.1 $p >/dev/null 2>&1; then echo "$p ok"; else echo "$p fail"; fi; done`
	const result = await runCommand(
		"docker",
		["compose", "exec", "-T", "conflux-da-node", "sh", "-c", script],
		{},
		25_000,
	)
	const results = ports.map((port) => ({
		port,
		ok: new RegExp(`^${port} ok$`, "m").test(result.stdout),
	}))
	res.json({
		ok: result.code === 0,
		results,
		error: result.code === 0 ? undefined : result.stderr.trim(),
	})
})

/**
 * DA 节点的启停：容错验证不靠一次性脚本，而是让用户自己决定跑几个节点，
 * 然后照常用「提交数据 / 恢复数据」走一遍，看链上事件与恢复结果是否符合预期。
 */
interface NodeTarget {
	readonly id: string
	readonly service: string
	/** retriever 属于 compose 的 recovery profile，启动时要带上。 */
	readonly profile?: string
}

const nodeTargets: readonly NodeTarget[] = [
	{ id: "node-1", service: "conflux-da-node" },
	{ id: "node-2", service: "conflux-da-node-2" },
	{ id: "node-3", service: "conflux-da-node-3" },
	{ id: "retriever", service: "conflux-da-retriever", profile: "recovery" },
]

interface NodeStatus {
	readonly id: string
	readonly service: string
	readonly state: string
	readonly health: string
	readonly status: string
}

/** 注意：用 `ps -a` 才能看到被 stop 掉的节点，否则停掉的节点会直接消失。 */
app.get("/api/nodes", requireChecks, async (_req, res) => {
	const result = await runCommand(
		"docker",
		["compose", "--profile", "recovery", "ps", "-a", "--format", "json"],
		{},
		25_000,
	)
	const byService = new Map<string, Record<string, string>>()
	for (const line of result.stdout.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed) continue
		try {
			const raw = JSON.parse(trimmed) as Record<string, string>
			const service = raw.Service ?? ""
			if (service) byService.set(service, raw)
		} catch {
			// 单行解析失败就跳过，不影响其它节点。
		}
	}

	const nodes: NodeStatus[] = nodeTargets.map((target) => {
		const raw = byService.get(target.service)
		return {
			id: target.id,
			service: target.service,
			state: raw?.State ?? "missing",
			health: raw?.Health ?? "",
			status: raw?.Status ?? "",
		}
	})

	res.json({ ok: result.code === 0, nodes, error: result.code === 0 ? undefined : result.stderr.trim() })
})

function findNodeTarget(id: string): NodeTarget | undefined {
	return nodeTargets.find((target) => target.id === id)
}

/** 启动一个节点。`--no-deps` 避免把整条依赖链（合约部署、资金脚本）重新拉起来。 */
app.post("/api/nodes/:id/start", requireChecks, async (req, res) => {
	const target = findNodeTarget(String(req.params.id))
	if (!target) {
		res.status(404).json({ error: "unknown node" })
		return
	}

	const args = ["compose"]
	if (target.profile) args.push("--profile", target.profile)
	args.push("up", "-d", "--no-deps", target.service)

	const result = await runCommand("docker", args, {}, 180_000)
	res.json({
		ok: result.code === 0,
		output: `${result.stdout}${result.stderr}`.trim(),
	})
})

app.post("/api/nodes/:id/stop", requireChecks, async (req, res) => {
	const target = findNodeTarget(String(req.params.id))
	if (!target) {
		res.status(404).json({ error: "unknown node" })
		return
	}

	const result = await runCommand("docker", ["compose", "stop", target.service], {}, 90_000)
	res.json({
		ok: result.code === 0,
		output: `${result.stdout}${result.stderr}`.trim(),
	})
})

/**
 * 一键重启 DA 运行时：encoder、3 个 DA 节点、retriever 全部 force-recreate，再重启 disperser。
 *
 * 不碰 conflux-chain 与合约部署任务 —— 链数据在命名卷里、合约地址写死在节点配置里，
 * 所以链上历史事件（DataUpload 等）不受影响。但节点切片、disperser 的 memory db 都在容器内，
 * 重建后会一起清空，这正好是演示前想要的「干净环境」：旧 blob 再也恢复不出来。
 */
const restartTargets = [
	"conflux-da-encoder",
	"conflux-da-node",
	"conflux-da-node-2",
	"conflux-da-node-3",
	"conflux-da-retriever",
] as const

const RESTART_NODE_SERVICES = ["conflux-da-node", "conflux-da-node-2", "conflux-da-node-3"] as const

interface RestartStep {
	readonly name: string
	readonly ok: boolean
	readonly output: string
}

/** 等节点 healthy，避免 disperser 刚重启就连不上（最多等约 2 分钟）。 */
async function waitForNodesHealthy(timeoutMs = 120_000): Promise<boolean> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		const result = await runCommand("docker", ["compose", "ps", "--format", "json"], {}, 20_000)
		const byService = new Map<string, Record<string, string>>()
		for (const line of result.stdout.split("\n")) {
			const trimmed = line.trim()
			if (!trimmed) continue
			try {
				const raw = JSON.parse(trimmed) as Record<string, string>
				if (raw.Service) byService.set(raw.Service, raw)
			} catch {
				// 忽略解析失败的行
			}
		}
		const allHealthy = RESTART_NODE_SERVICES.every((service) => {
			const raw = byService.get(service)
			return raw?.State === "running" && (!raw?.Health || raw.Health === "healthy")
		})
		if (allHealthy) return true
		await new Promise((resolve) => setTimeout(resolve, 3_000))
	}
	return false
}

let restartInFlight = false

app.post("/api/checks/restart", requireChecks, async (_req, res) => {
	if (restartInFlight) {
		res.status(409).json({ error: "重启正在进行中，请稍候" })
		return
	}
	restartInFlight = true
	const steps: RestartStep[] = []
	const startedAt = Date.now()
	try {
		const recreate = await runCommand(
			"docker",
			["compose", "--profile", "recovery", "up", "-d", "--no-deps", "--force-recreate", ...restartTargets],
			{},
			240_000,
		)
		steps.push({
			name: "重建节点 / encoder / retriever",
			ok: recreate.code === 0,
			output: `${recreate.stdout}${recreate.stderr}`.trim(),
		})

		const healthy = await waitForNodesHealthy()
		steps.push({
			name: "等待 DA 节点就绪",
			ok: healthy,
			output: healthy ? "3 个节点均 running 且 healthy" : "等待超时：请查看节点日志",
		})

		const dispersal = await runCommand("docker", ["compose", "restart", "conflux-da-disperser"], {}, 120_000)
		steps.push({
			name: "重启 disperser",
			ok: dispersal.code === 0,
			output: `${dispersal.stdout}${dispersal.stderr}`.trim(),
		})

		res.json({
			ok: steps.every((step) => step.ok),
			steps,
			durationMs: Date.now() - startedAt,
		})
	} finally {
		restartInFlight = false
	}
})

// 静态资源 + SPA 回退：必须放在所有 /api 路由之后，否则会把接口请求抢走。
if (serveDist) {
	app.use(
		express.static(distDir, {
			// 带 hash 的产物可以长缓存，index.html 必须每次校验，否则发布会看到旧页面。
			setHeaders: (res, filePath) => {
				if (filePath.endsWith("index.html")) {
					res.setHeader("cache-control", "no-cache")
				} else if (/assets[\\/]/.test(filePath)) {
					res.setHeader("cache-control", "public, max-age=31536000, immutable")
				}
			},
		}),
	)
	// 前端路由是 SPA，任何非 /api 的未知路径都交给 index.html 处理。
	app.get(/^(?!\/api\/).*/, (_req, res) => {
		res.sendFile(path.join(distDir, "index.html"))
	})
}

app.listen(port, bindAddress, () => {
	console.log(`[da-proxy] listening on http://${bindAddress}:${port}`)
	console.log(`[da-proxy] disperser gRPC -> ${disperserUrl}`)
	console.log(`[da-proxy] chain rpc      -> ${rpcUrl}`)
	console.log(`[da-proxy] static dist    -> ${serveDist ? distDir : "disabled (dev mode)"}`)
})
