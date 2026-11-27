import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { type DaNodeStatus, getNodes, startNode, stopNode } from "../../data/da-client-api"

const DA_NODE_IDS = ["node-1", "node-2", "node-3"] as const

function isRunning(node: DaNodeStatus | undefined): boolean {
	return node?.state === "running"
}

function isHealthy(node: DaNodeStatus | undefined): boolean {
	return isRunning(node) && (node?.health === "" || node?.health === "healthy")
}

type NodePhase = "loading" | "starting" | "running" | "unhealthy" | "stopped"

/** 刚启动的节点会处于 health=starting，这时别直接报「异常」，否则看起来像出错了。 */
function phaseOf(node: DaNodeStatus | undefined): NodePhase {
	if (!node) return "loading"
	if (!isRunning(node)) return "stopped"
	if (isHealthy(node)) return "running"
	if (node.health === "starting") return "starting"
	return "unhealthy"
}

/**
 * 环境页里的「DA 节点」区块：直接启动/停止节点与 retriever，
 * 方便演示时按需构造「节点不足 → 验证失败」这类容错场景。
 */
export function NodesSection() {
	const { t } = useTranslation("explorer")
	const queryClient = useQueryClient()
	const [pendingId, setPendingId] = useState<string | null>(null)
	const [error, setError] = useState<string | null>(null)

	// 启停是别人（docker / 脚本）也能改的状态，所以定时拉一次，别只信本地缓存。
	const nodes = useQuery({
		queryKey: ["da", "nodes"],
		queryFn: getNodes,
		refetchInterval: 5_000,
	})

	const action = useMutation({
		mutationFn: ({ id, act }: { id: string; act: "start" | "stop" }) =>
			act === "start" ? startNode(id) : stopNode(id),
		onMutate: ({ id }) => {
			setPendingId(id)
			setError(null)
		},
		onSettled: async () => {
			setPendingId(null)
			await queryClient.invalidateQueries({ queryKey: ["da", "nodes"] })
		},
		onError: (err: Error) => setError(err.message),
	})

	const byId = new Map((nodes.data?.nodes ?? []).map((node) => [node.id, node]))
	const runningNodes = DA_NODE_IDS.filter((id) => isHealthy(byId.get(id))).length
	const retriever = byId.get("retriever")
	const retrieverRunning = isRunning(retriever)

	const toggle = (id: string, running: boolean) => {
		action.mutate({ id, act: running ? "stop" : "start" })
	}

	const renderNode = (id: string, label: string) => {
		const node = byId.get(id)
		const running = isRunning(node)
		const phase = phaseOf(node)
		const badgeClass =
			phase === "running" ? "badge badge--ok" : phase === "unhealthy" ? "badge badge--warn" : "badge badge--idle"
		return (
			<li className="node-item" key={id}>
				<span className={badgeClass}>{t(`checks.nodes.state.${phase}`)}</span>
				<div className="node-item__main">
					<strong>{label}</strong>
					<span className="muted-value">
						<code>{node?.service ?? id}</code>
						{node?.status ? ` · ${node.status}` : ""}
					</span>
				</div>
				<button
					className={running ? "secondary-button" : "primary-button"}
					disabled={pendingId !== null || nodes.isLoading}
					onClick={() => toggle(id, running)}
					type="button"
				>
					{pendingId === id
						? t("checks.nodes.actions.working")
						: running
							? t("checks.nodes.actions.stop")
							: t("checks.nodes.actions.start")}
				</button>
			</li>
		)
	}

	return (
		<>
			{nodes.isError ? <p className="status-banner status-banner--error">{(nodes.error as Error).message}</p> : null}
			{error ? <p className="status-banner status-banner--error">{error}</p> : null}

			<div className="panel node-panel">
				<header className="node-panel__head">
					<div>
						<h2>{t("checks.nodes.pool.title")}</h2>
						<p className="muted-value">{t("checks.nodes.pool.summary", { running: runningNodes, total: 3 })}</p>
					</div>
					<button
						className="secondary-button"
						disabled={nodes.isFetching}
						onClick={() => void nodes.refetch()}
						type="button"
					>
						{t("checks.nodes.actions.refresh")}
					</button>
				</header>

				<ul className="node-list">
					{DA_NODE_IDS.map((id, index) => renderNode(id, t("checks.nodes.pool.node", { index: index + 1 })))}
				</ul>

				<p className="field-hint">{t("checks.nodes.pool.hint")}</p>
			</div>

			<div className="panel node-panel">
				<header className="node-panel__head">
					<div>
						<h2>{t("checks.nodes.retriever.title")}</h2>
						<p className="muted-value">
							{retrieverRunning ? t("checks.nodes.retriever.on") : t("checks.nodes.retriever.off")}
						</p>
					</div>
				</header>
				<ul className="node-list">{renderNode("retriever", t("checks.nodes.retriever.label"))}</ul>
				<p className="field-hint">{t("checks.nodes.retriever.hint")}</p>
			</div>
		</>
	)
}
