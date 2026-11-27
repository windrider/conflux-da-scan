import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { CopyButton } from "../../components/copy-button"
import { truncateMiddle } from "../../components/format"
import { type BlobStatusResult, type DisperseResult, disperseBlob, getBlobStatus } from "../../data/da-client-api"
import {
	clearSubmissions,
	loadSubmissions,
	removeSubmission,
	type SubmissionRecord,
	saveSubmission,
} from "../../data/submission-history"

async function sleep(ms: number) {
	await new Promise((resolve) => window.setTimeout(resolve, ms))
}

export function SubmitPage() {
	const { t } = useTranslation("explorer")
	const [text, setText] = useState("hello conflux da")
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [disperse, setDisperse] = useState<DisperseResult | null>(null)
	const [status, setStatus] = useState<BlobStatusResult | null>(null)
	// 历史记录放 localStorage：store 里的 storageRoot 离开页面也不会丢。
	const [history, setHistory] = useState<SubmissionRecord[]>(() => loadSubmissions())

	async function onFileChange(file: File | null) {
		if (!file) return
		const buffer = new Uint8Array(await file.arrayBuffer())
		const asText = new TextDecoder().decode(buffer)
		setText(asText)
	}

	async function onSubmit() {
		setBusy(true)
		setError(null)
		setDisperse(null)
		setStatus(null)
		try {
			const bytes = new TextEncoder().encode(text)
			if (bytes.length === 0) {
				throw new Error("数据不能为空")
			}
			const result = await disperseBlob(bytes)
			setDisperse(result)

			let latest = await getBlobStatus(result.requestId)
			setStatus(latest)
			// disperser 是异步批处理：pull-interval 30s + 签名 + 等 receipt，
			// 正常 30–60s 拿到 storageRoot，偶发到 3–5 分钟，所以给足 6 分钟。
			for (let i = 0; i < 120; i += 1) {
				if (
					latest.storageRoot ||
					["FINALIZED", "CONFIRMED", "FAILED", "INSUFFICIENT_SIGNATURES"].includes(latest.status)
				) {
					break
				}
				await sleep(3000)
				latest = await getBlobStatus(result.requestId)
				setStatus(latest)
			}

			if (latest.storageRoot) {
				setHistory(
					saveSubmission({
						storageRoot: latest.storageRoot as `0x${string}`,
						epoch: String(latest.epoch ?? ""),
						quorumId: String(latest.quorumId ?? "0"),
						requestId: result.requestId,
						byteLength: bytes.length,
						createdAt: Date.now(),
					}),
				)
			}
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err))
		} finally {
			setBusy(false)
		}
	}

	return (
		<section className="page-section">
			<header className="page-heading">
				<div>
					<p className="eyebrow">Operations</p>
					<h1>{t("submit.title")}</h1>
				</div>
				<p>{t("submit.description")}</p>
			</header>

			<div className="panel form-stack">
				<label className="field">
					<span>{t("submit.chooseFile")}</span>
					<input onChange={(event) => void onFileChange(event.target.files?.[0] ?? null)} type="file" />
				</label>
				<label className="field">
					<span>{t("submit.orPaste")}</span>
					<textarea onChange={(event) => setText(event.target.value)} rows={8} value={text} />
				</label>
				<button className="primary-button" disabled={busy} onClick={() => void onSubmit()} type="button">
					{busy ? (disperse ? t("submit.polling") : t("submit.submitting")) : t("submit.submit")}
				</button>
				{error ? <p className="status-banner status-banner--error">{error}</p> : null}
			</div>

			{(disperse || status) && (
				<section className="panel">
					<h2>{t("submit.result")}</h2>
					{disperse ? (
						<p className="mono-row">
							<strong>{t("submit.requestId")}:</strong> <code>{disperse.requestId}</code>
							<CopyButton value={disperse.requestId} />
						</p>
					) : null}
					{status ? (
						<>
							<p>
								<strong>{t("submit.status")}:</strong> {status.status}
							</p>
							{status.storageRoot ? (
								<>
									<p className="mono-row">
										<strong>storageRoot:</strong> <code>{status.storageRoot}</code>
										<CopyButton value={status.storageRoot} />
									</p>
									<p>
										epoch={status.epoch ?? "—"} · quorumId={status.quorumId ?? "—"}
									</p>
									<Link search={{ storageRoot: status.storageRoot }} to="/retrieve">
										{t("submit.goRetrieve")}
									</Link>
								</>
							) : (
								<p className="field-hint">{t("submit.pendingHint")}</p>
							)}
						</>
					) : null}
				</section>
			)}

			<section className="panel">
				<header className="panel__header">
					<h2>{t("submit.history.title")}</h2>
					{history.length > 0 ? (
						<button
							className="secondary-button"
							onClick={() => {
								clearSubmissions()
								setHistory([])
							}}
							type="button"
						>
							{t("submit.history.clear")}
						</button>
					) : null}
				</header>
				<p className="field-hint">{t("submit.history.desc")}</p>

				{history.length ? (
					<ul className="submission-list">
						{history.map((item) => (
							<li className="submission-item" key={`${item.storageRoot}-${item.epoch}-${item.quorumId}`}>
								<div className="submission-item__main">
									<code title={item.storageRoot}>{truncateMiddle(item.storageRoot, 14, 10)}</code>
									<span className="muted-value">
										{t("submit.history.meta", {
											bytes: item.byteLength,
											epoch: item.epoch,
											quorum: item.quorumId,
											time: new Date(item.createdAt).toLocaleString(),
										})}
									</span>
								</div>
								<div className="submission-item__actions">
									<CopyButton value={item.storageRoot} />
									<Link className="primary-button" search={{ storageRoot: item.storageRoot }} to="/retrieve">
										{t("submit.history.retrieve")}
									</Link>
									<button
										aria-label={t("submit.history.remove")}
										className="secondary-button"
										onClick={() => setHistory(removeSubmission(item))}
										type="button"
									>
										{t("submit.history.remove")}
									</button>
								</div>
							</li>
						))}
					</ul>
				) : (
					<p className="muted-value">{t("submit.history.empty")}</p>
				)}
			</section>
		</section>
	)
}
