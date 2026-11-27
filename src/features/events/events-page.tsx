import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { formatReward, truncateMiddle } from "../../components/format"
import { Pagination } from "../../components/pagination"
import { DA_EVENT_TYPES, type DaEventType } from "../../da/types"
import { useDaEventStats, useDaEvents, useDaSync } from "../../hooks/use-da-index"

export interface EventsPageProps {
	readonly tab: DaEventType
	readonly page: number
	readonly root?: string
}

export function EventsPage({ tab, page, root }: EventsPageProps) {
	const { t } = useTranslation("explorer")
	const sync = useDaSync()
	const stats = useDaEventStats()
	const events = useDaEvents(tab, page, 20, root)
	const navigate = useNavigate()
	const [filter, setFilter] = useState(root ?? "")

	const totalPages = Math.max(1, Math.ceil((events.data?.total ?? 0) / 20))
	const isRewardTab = tab === "DAReward"

	return (
		<section className="page-section">
			<header className="page-heading">
				<div>
					<p className="eyebrow">On-chain events</p>
					<h1>{t("events.title")}</h1>
				</div>
				<p>{t("events.description")}</p>
			</header>

			{sync.sync.isError ? (
				<p className="status-banner status-banner--error">{(sync.sync.error as Error).message}</p>
			) : null}
			{!sync.sync.isSuccess && !sync.sync.isError ? <p className="status-banner">{t("events.syncing")}</p> : null}

			<div className="event-toolbar">
				<nav aria-label={t("events.tabsAria")} className="tabs">
					{DA_EVENT_TYPES.map((type) => (
						<Link
							aria-current={type === tab ? "page" : undefined}
							className="tab"
							key={type}
							search={{ page: 1, root: root || undefined, tab: type }}
							to="/events"
						>
							{type}
							{stats.data ? (
								<span className="tab__count">
									{type === "DataUpload"
										? stats.data.uploadEvents
										: type === "ErasureCommitmentVerified"
											? stats.data.verifiedEvents
											: stats.data.rewardEvents}
								</span>
							) : null}
						</Link>
					))}
				</nav>

				<form
					className="filter-row"
					onSubmit={(event) => {
						event.preventDefault()
						void navigate({
							to: "/events",
							search: { tab, page: 1, root: filter.trim() || undefined },
						})
					}}
				>
					<input
						aria-label={t("events.filter.placeholder")}
						className="text-input"
						onChange={(event) => setFilter(event.target.value)}
						placeholder={t("events.filter.placeholder")}
						value={filter}
					/>
					<button className="primary-button" type="submit">
						{t("events.filter.apply")}
					</button>
					{root ? (
						<Link className="secondary-button" search={{ page: 1, tab }} to="/events">
							{t("events.filter.clear")}
						</Link>
					) : null}
				</form>
			</div>

			<div className="panel">
				{events.data?.items.length ? (
					<>
						<p className="muted-value">
							{t("events.total", { count: events.data.total })}
							{root ? ` · root=${truncateMiddle(root, 10, 8)}` : ""}
						</p>
						<div className="data-table-wrap">
							<table className="data-table">
								<thead>
									<tr>
										<th>{t("events.columns.block")}</th>
										<th>{t("events.columns.tx")}</th>
										<th>{t("events.columns.logIndex")}</th>
										<th>{t("events.columns.dataRoot")}</th>
										<th>{t("events.columns.epoch")}</th>
										<th>{t("events.columns.quorum")}</th>
										{isRewardTab ? (
											<>
												<th>{t("events.columns.sampleRound")}</th>
												<th>{t("events.columns.cell")}</th>
												<th>{t("events.columns.beneficiary")}</th>
												<th>{t("events.columns.reward")}</th>
											</>
										) : null}
									</tr>
								</thead>
								<tbody>
									{events.data.items.map((item) => (
										<tr key={`${item.transactionHash}-${item.logIndex}`}>
											<td>{item.blockNumber.toString()}</td>
											<td>
												<code title={item.transactionHash}>{truncateMiddle(item.transactionHash, 8, 6)}</code>
											</td>
											<td>{item.logIndex}</td>
											<td>
												<code title={item.dataRoot}>{truncateMiddle(item.dataRoot, 10, 8)}</code>
											</td>
											<td>{item.epoch.toString()}</td>
											<td>{item.quorumId.toString()}</td>
											{isRewardTab ? (
												<>
													<td>{item.sampleRound?.toString() ?? "—"}</td>
													<td>
														{item.lineIndex !== undefined ? `${item.lineIndex}·${item.sublineIndex ?? "—"}` : "—"}
													</td>
													<td>
														{item.beneficiary ? (
															<code title={item.beneficiary}>{truncateMiddle(item.beneficiary, 8, 6)}</code>
														) : (
															"—"
														)}
													</td>
													<td>{formatReward(item.reward)}</td>
												</>
											) : null}
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<Pagination page={page} search={{ tab, root }} to="/events" totalPages={totalPages} />
					</>
				) : sync.sync.isSuccess && events.isSuccess ? (
					<p className="muted-value">{t("events.empty")}</p>
				) : (
					<p className="table-loading">{t("events.loading")}</p>
				)}
			</div>
		</section>
	)
}
