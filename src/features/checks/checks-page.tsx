import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { MetricCard } from "../../components/metric-card"
import {
	getPortCheck,
	getServiceCheck,
	type PortsCheckResult,
	type RestartResult,
	restartEnvironment,
	type ServiceCheckResult,
} from "../../data/da-client-api"
import { useDaEnvironment } from "../../hooks/use-da-index"
import { NodesSection } from "./nodes-section"

const NODE_PORTS = [34001, 34002, 34003]
const RETRIEVER_PORT = 34005

export function ChecksPage() {
	const { t } = useTranslation("explorer")
	const queryClient = useQueryClient()
	const env = useDaEnvironment()
	const data = env.data
	// 重启会清掉节点切片与 disperser 内存库，属于「不可撤销」操作，所以要点两次才执行。
	const [confirmRestart, setConfirmRestart] = useState(false)

	const services = useMutation<ServiceCheckResult, Error, void>({
		mutationFn: getServiceCheck,
	})
	const ports = useMutation<PortsCheckResult, Error, void>({ mutationFn: getPortCheck })
	const restart = useMutation<RestartResult, Error, void>({
		mutationFn: restartEnvironment,
		onSettled: async () => {
			setConfirmRestart(false)
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: ["da", "nodes"] }),
				queryClient.invalidateQueries({ queryKey: ["da", "environment"] }),
			])
			services.reset()
			ports.reset()
		},
	})

	const runningServices = services.data?.services.filter(
		(s) => s.state === "running" && (s.health === "" || s.health === "healthy"),
	).length
	const totalServices = services.data?.services.length ?? 0

	const restartLabel = restart.isPending
		? t("checks.restart.running")
		: confirmRestart
			? t("checks.restart.confirm")
			: t("checks.restart.action")

	return (
		<section className="page-section">
			<header className="page-heading">
				<div>
					<p className="eyebrow">Environment</p>
					<h1>{t("checks.title")}</h1>
				</div>
				<div className="page-heading__status">
					<p>{t("checks.description")}</p>
					<div className="restart-actions">
						<button
							className={confirmRestart ? "primary-button" : "secondary-button"}
							disabled={restart.isPending}
							onClick={() => {
								if (!confirmRestart) {
									setConfirmRestart(true)
									return
								}
								restart.mutate()
							}}
							type="button"
						>
							{restartLabel}
						</button>
						{confirmRestart && !restart.isPending ? (
							<button className="secondary-button" onClick={() => setConfirmRestart(false)} type="button">
								{t("checks.restart.cancel")}
							</button>
						) : null}
					</div>
				</div>
			</header>

			<p className="field-hint">{t("checks.restart.hint")}</p>

			{restart.isError ? <p className="status-banner status-banner--error">{restart.error.message}</p> : null}
			{restart.data ? (
				<div className={restart.data.ok ? "status-banner" : "status-banner status-banner--error"}>
					<p>
						<strong>{t("checks.restart.done", { seconds: Math.round(restart.data.durationMs / 1000) })}</strong>
					</p>
					<ul className="check-list">
						{restart.data.steps.map((step) => (
							<li className="check-item" key={step.name}>
								<span className={step.ok ? "badge badge--ok" : "badge badge--warn"}>
									{step.ok ? t("checks.services.ok") : t("checks.services.warn")}
								</span>
								<span>{step.name}</span>
								<span className="muted-value restart-step__output" title={step.output}>
									{step.output}
								</span>
							</li>
						))}
					</ul>
				</div>
			) : null}

			{env.isError ? <p className="status-banner status-banner--error">{(env.error as Error).message}</p> : null}

			<div className="metric-grid">
				<MetricCard
					detail={
						data
							? t("checks.rpc.ok", {
									chainId: data.chainId,
									block: data.latestBlock.toString(),
								})
							: t("checks.loading")
					}
					label={t("checks.rpc.label")}
					value={data ? "OK" : "—"}
				/>
				{data?.contracts.map((contract) => (
					<MetricCard
						detail={
							<>
								<span className={contract.deployed ? "badge badge--ok" : "badge badge--warn"}>
									{contract.deployed ? t("checks.contract.deployed") : t("checks.contract.notDeployed")}
								</span>{" "}
								{t("checks.contract.bytecode", { bytes: contract.bytecodeBytes })}
								<br />
								<code title={contract.address}>
									{contract.address.slice(0, 10)}…{contract.address.slice(-8)}
								</code>
							</>
						}
						key={contract.address}
						label={`${contract.label} (${t("checks.contract.label")})`}
						value={contract.deployed ? "OK" : "—"}
					/>
				))}
				<MetricCard
					detail={
						data
							? data.disperserOk
								? t("checks.disperser.ok", { target: data.disperserTarget })
								: t("checks.disperser.fail")
							: t("checks.loading")
					}
					label={t("checks.disperser.label")}
					value={data?.disperserOk ? "OK" : "—"}
				/>
			</div>

			<NodesSection />

			<div className="check-cards">
				<article className="check-card">
					<header className="check-card__head">
						<h2>{t("checks.services.title")}</h2>
						<button
							className="primary-button"
							disabled={services.isPending}
							onClick={() => services.mutate()}
							type="button"
						>
							{services.isPending ? t("checks.actions.running") : t("checks.actions.run")}
						</button>
					</header>
					<p className="check-card__desc">{t("checks.services.desc")}</p>

					{services.data ? (
						<>
							<p className="muted-value">
								{t("checks.services.summary", {
									running: runningServices,
									total: totalServices,
								})}
							</p>
							{services.data.error ? <p className="status-banner status-banner--error">{services.data.error}</p> : null}
							<ul className="check-list">
								{services.data.services.map((service) => {
									const healthy = service.state === "running" && (service.health === "" || service.health === "healthy")
									return (
										<li className="check-item" key={service.service}>
											<span className={healthy ? "badge badge--ok" : "badge badge--warn"}>
												{healthy ? t("checks.services.ok") : t("checks.services.warn")}
											</span>
											<code>{service.service}</code>
											<span className="muted-value">
												{[service.state, service.health, service.status].filter(Boolean).join(" · ")}
											</span>
										</li>
									)
								})}
							</ul>
						</>
					) : (
						<p className="muted-value">{t("checks.pending")}</p>
					)}
					{services.isError ? <p className="status-banner status-banner--error">{services.error.message}</p> : null}
				</article>

				<article className="check-card">
					<header className="check-card__head">
						<h2>{t("checks.ports.title")}</h2>
						<button className="primary-button" disabled={ports.isPending} onClick={() => ports.mutate()} type="button">
							{ports.isPending ? t("checks.actions.running") : t("checks.actions.run")}
						</button>
					</header>
					<p className="check-card__desc">{t("checks.ports.desc")}</p>

					{ports.data ? (
						<>
							{ports.data.error ? <p className="status-banner status-banner--error">{ports.data.error}</p> : null}
							<ul className="check-list">
								{ports.data.results.map((result) => {
									const optional = result.port === RETRIEVER_PORT
									return (
										<li className="check-item" key={result.port}>
											<span
												className={result.ok ? "badge badge--ok" : optional ? "badge badge--idle" : "badge badge--warn"}
											>
												{result.ok
													? t("checks.ports.ok")
													: optional
														? t("checks.ports.optional")
														: t("checks.ports.fail")}
											</span>
											<span>
												{optional
													? t("checks.ports.retriever")
													: t("checks.ports.node", { index: NODE_PORTS.indexOf(result.port) + 1 })}
											</span>
											<code>:{result.port}</code>
										</li>
									)
								})}
							</ul>
						</>
					) : (
						<p className="muted-value">{t("checks.pending")}</p>
					)}
					{ports.isError ? <p className="status-banner status-banner--error">{ports.error.message}</p> : null}
				</article>
			</div>
		</section>
	)
}
