import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { CopyButton } from "../../components/copy-button"
import { useDaBlob } from "../../hooks/use-da-index"

export function BlobDetailPage({
	dataRoot,
	epoch,
	quorumId,
}: {
	readonly dataRoot: string
	readonly epoch?: string
	readonly quorumId?: string
}) {
	const { t } = useTranslation("explorer")
	const blob = useDaBlob(dataRoot, epoch, quorumId)

	if (blob.isLoading) {
		return <p>加载中…</p>
	}

	if (!blob.data) {
		return (
			<section className="page-section">
				<h1>{t("blobDetail.title")}</h1>
				<p>{t("blobDetail.notFound")}</p>
			</section>
		)
	}

	const record = blob.data

	return (
		<section className="page-section">
			<header className="page-heading">
				<div>
					<p className="eyebrow">{t("blobDetail.lifecycle")}</p>
					<h1>{t("blobDetail.title")}</h1>
				</div>
				<Link search={{ storageRoot: record.dataRoot }} title={t("blobDetail.retrieveHint")} to="/retrieve">
					{t("blobDetail.retrieve")}
				</Link>
			</header>

			<p className="field-hint">{t("blobDetail.retrieveHint")}</p>

			<dl className="detail-grid">
				<div>
					<dt>Data Root</dt>
					<dd className="mono-row">
						<code>{record.dataRoot}</code>
						<CopyButton value={record.dataRoot} />
					</dd>
				</div>{" "}
				<div>
					<dt>Epoch</dt>
					<dd>{record.epoch.toString()}</dd>
				</div>
				<div>
					<dt>Quorum ID</dt>
					<dd>{record.quorumId.toString()}</dd>
				</div>
				<div>
					<dt>Status</dt>
					<dd>{t(`blobs.status.${record.status}`)}</dd>
				</div>
				<div>
					<dt>Upload block / tx</dt>
					<dd>
						{record.uploadBlock?.toString() ?? "—"} / {record.uploadTxHash ?? "—"}
					</dd>
				</div>
				<div>
					<dt>Verified block / tx</dt>
					<dd>
						{record.verifiedBlock?.toString() ?? "—"} / {record.verifiedTxHash ?? "—"}
					</dd>
				</div>
				<div>
					<dt>Reward events</dt>
					<dd>{record.rewardCount}</dd>
				</div>
			</dl>
		</section>
	)
}
