import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { truncateMiddle } from "../../components/format"
import { Pagination } from "../../components/pagination"
import { useDaBlobs, useDaSync } from "../../hooks/use-da-index"

export function BlobsPage({ page }: { readonly page: number }) {
	const { t } = useTranslation("explorer")
	const sync = useDaSync()
	const blobs = useDaBlobs(page, 20)
	const totalPages = Math.max(1, Math.ceil((blobs.data?.total ?? 0) / 20))

	return (
		<section className="page-section">
			<header className="page-heading">
				<div>
					<p className="eyebrow">Explorer</p>
					<h1>{t("blobs.title")}</h1>
				</div>
				<p>{t("blobs.description")}</p>
			</header>

			{sync.sync.isError ? (
				<p className="status-banner status-banner--error">{(sync.sync.error as Error).message}</p>
			) : null}

			{blobs.data?.items.length ? (
				<>
					<table className="data-table">
						<thead>
							<tr>
								<th>{t("blobs.columns.dataRoot")}</th>
								<th>{t("blobs.columns.epoch")}</th>
								<th>{t("blobs.columns.quorum")}</th>
								<th>{t("blobs.columns.status")}</th>
								<th>{t("blobs.columns.uploadBlock")}</th>
								<th>{t("blobs.columns.verifiedBlock")}</th>
								<th>{t("blobs.columns.rewards")}</th>
							</tr>
						</thead>
						<tbody>
							{blobs.data.items.map((blob) => (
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
									<td>{blob.quorumId.toString()}</td>
									<td>{t(`blobs.status.${blob.status}`)}</td>
									<td>{blob.uploadBlock?.toString() ?? "—"}</td>
									<td>{blob.verifiedBlock?.toString() ?? "—"}</td>
									<td>{blob.rewardCount}</td>
								</tr>
							))}
						</tbody>
					</table>
					<Pagination page={page} to="/blobs" totalPages={totalPages} />
				</>
			) : (
				<p>{t("blobs.empty")}</p>
			)}
		</section>
	)
}
