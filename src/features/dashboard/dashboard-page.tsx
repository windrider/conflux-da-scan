import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { formatInteger, truncateMiddle } from "../../components/format"
import { MetricCard } from "../../components/metric-card"
import { useDaBlobs, useDaSummary, useDaSync } from "../../hooks/use-da-index"

export function DashboardPage() {
	const { i18n, t } = useTranslation(["common", "explorer"])
	const locale = i18n.resolvedLanguage ?? i18n.language
	const sync = useDaSync()
	const summary = useDaSummary()
	const recent = useDaBlobs(1, 5)

	return (
		<section aria-labelledby="overview-title" className="page-section">
			<header className="page-heading">
				<div>
					<p className="eyebrow">DA</p>
					<h1 id="overview-title">{t("dashboard.title", { ns: "explorer" })}</h1>
				</div>
				<div className="page-heading__status">
					<p>{t("dashboard.description", { ns: "explorer" })}</p>
					<button
						className="secondary-button"
						disabled={sync.sync.isFetching}
						onClick={() => void sync.sync.refetch()}
						type="button"
					>
						{t("actions.refresh")}
					</button>
				</div>
			</header>

			{sync.sync.isError ? (
				<p className="status-banner status-banner--error">
					{(sync.sync.error as Error).message || "同步失败：请确认本地链 RPC 已启动"}
				</p>
			) : null}

			{summary.data ? (
				<div className="metric-grid">
					<MetricCard
						label={t("dashboard.latestBlock", { ns: "explorer" })}
						value={formatInteger(summary.data.latestBlock, locale)}
					/>
					<MetricCard
						label={t("dashboard.clockEpoch", { ns: "explorer" })}
						value={formatInteger(summary.data.clockEpoch, locale)}
					/>
					<MetricCard
						label={t("dashboard.finalizedEpoch", { ns: "explorer" })}
						value={formatInteger(summary.data.finalizedEpoch, locale)}
					/>
					<MetricCard
						label={t("dashboard.uploads", { ns: "explorer" })}
						value={formatInteger(summary.data.uploadCount, locale)}
					/>
					<MetricCard
						label={t("dashboard.verified", { ns: "explorer" })}
						value={formatInteger(summary.data.verifiedCount, locale)}
					/>
					<MetricCard
						label={t("dashboard.pending", { ns: "explorer" })}
						value={formatInteger(summary.data.pendingVerifyCount, locale)}
					/>
					<MetricCard
						label={t("dashboard.rewards", { ns: "explorer" })}
						value={formatInteger(summary.data.rewardCount, locale)}
					/>
				</div>
			) : (
				<p>{sync.sync.isFetching ? "同步中…" : "等待数据…"}</p>
			)}

			<section className="panel">
				<header className="panel__header">
					<h2>{t("dashboard.recent", { ns: "explorer" })}</h2>
					<Link search={{ page: 1 }} to="/blobs">
						{t("dashboard.viewAll", { ns: "explorer" })}
					</Link>
				</header>
				{recent.data?.items.length ? (
					<table className="data-table">
						<thead>
							<tr>
								<th>Data Root</th>
								<th>Epoch</th>
								<th>Status</th>
							</tr>
						</thead>
						<tbody>
							{recent.data.items.map((blob) => (
								<tr key={`${blob.dataRoot}-${blob.epoch}-${blob.quorumId}`}>
									<td>
										<Link
											params={{ dataRoot: blob.dataRoot }}
											search={{
												epoch: blob.epoch.toString(),
												quorumId: blob.quorumId.toString(),
											}}
											to="/blob/$dataRoot"
										>
											{truncateMiddle(blob.dataRoot, 10, 8)}
										</Link>
									</td>
									<td>{blob.epoch.toString()}</td>
									<td>{t(`blobs.status.${blob.status}`, { ns: "explorer" })}</td>
								</tr>
							))}
						</tbody>
					</table>
				) : sync.sync.isSuccess ? (
					<p>{t("blobs.empty", { ns: "explorer" })}</p>
				) : (
					<p>{t("dashboard.syncing", { ns: "explorer" })}</p>
				)}
			</section>
		</section>
	)
}
