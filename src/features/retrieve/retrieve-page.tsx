import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { retrieveBlob } from "../../data/da-client-api"
import { useDaBlobCandidates } from "../../hooks/use-da-index"

function base64ToBytes(base64: string): Uint8Array {
	const binary = atob(base64)
	const bytes = new Uint8Array(binary.length)
	for (let i = 0; i < binary.length; i += 1) {
		bytes[i] = binary.charCodeAt(i)
	}
	return bytes
}

const STORAGE_ROOT_PATTERN = /^0x[0-9a-fA-F]{64}$/

interface Attempt {
	readonly epoch: string
	readonly quorumId: string
}

export function RetrievePage({ initialStorageRoot = "" }: { readonly initialStorageRoot?: string }) {
	const { t } = useTranslation("explorer")
	const [storageRoot, setStorageRoot] = useState(initialStorageRoot)
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const [rawError, setRawError] = useState<string | null>(null)
	const [dataBase64, setDataBase64] = useState<string | null>(null)
	const [byteLength, setByteLength] = useState(0)
	const [resolved, setResolved] = useState<Attempt | null>(null)
	const [advanced, setAdvanced] = useState(false)
	const [manualEpoch, setManualEpoch] = useState("")
	const [manualQuorumId, setManualQuorumId] = useState("")

	const trimmedRoot = storageRoot.trim()
	const rootLooksValid = STORAGE_ROOT_PATTERN.test(trimmedRoot)
	const candidates = useDaBlobCandidates(rootLooksValid ? trimmedRoot : "")

	// epoch / quorumId 不再要求用户填写：链上 DataUpload 事件里就有。
	// 同一份数据被多次提交会得到同一个 dataRoot，因此可能有多个候选，按新到旧依次尝试。
	const attempts = useMemo<Attempt[]>(() => {
		if (manualEpoch.trim()) {
			return [{ epoch: manualEpoch.trim(), quorumId: manualQuorumId.trim() || "0" }]
		}
		return (candidates.data ?? []).map((c) => ({
			epoch: c.epoch.toString(),
			quorumId: c.quorumId.toString(),
		}))
	}, [candidates.data, manualEpoch, manualQuorumId])

	const preview = useMemo(() => {
		if (!dataBase64) return ""
		try {
			return new TextDecoder().decode(base64ToBytes(dataBase64))
		} catch {
			return ""
		}
	}, [dataBase64])

	async function onRetrieve() {
		setError(null)
		setRawError(null)
		setDataBase64(null)
		setResolved(null)
		if (!trimmedRoot) {
			setError(t("retrieve.emptyStorageRoot"))
			return
		}
		if (!rootLooksValid) {
			setError(t("retrieve.invalidStorageRoot"))
			return
		}
		if (attempts.length === 0) {
			// 索引里没有，说明这个 root 不在 DAEntrance 的 DataUpload 事件里，只能手动指定。
			setAdvanced(true)
			setError(t("retrieve.noCandidates"))
			return
		}

		setBusy(true)
		const failures: string[] = []
		try {
			for (const attempt of attempts) {
				try {
					const result = await retrieveBlob({
						storageRoot: trimmedRoot,
						epoch: attempt.epoch,
						quorumId: attempt.quorumId,
					})
					setDataBase64(result.dataBase64)
					setByteLength(result.byteLength)
					setResolved(attempt)
					return
				} catch (err) {
					const message = err instanceof Error ? err.message : String(err)
					failures.push(`epoch=${attempt.epoch} quorum=${attempt.quorumId}: ${message}`)
				}
			}
			// 所有候选 epoch 都取不到数据，基本只剩「节点上确实没有这份数据」一种解释。
			setError(t("retrieve.notEnoughRows", { attempts: attempts.length }))
			setRawError(failures.join("\n"))
		} finally {
			setBusy(false)
		}
	}

	function onDownload() {
		if (!dataBase64) return
		const bytes = Uint8Array.from(base64ToBytes(dataBase64))
		const blob = new Blob([bytes], { type: "application/octet-stream" })
		const url = URL.createObjectURL(blob)
		const anchor = document.createElement("a")
		anchor.href = url
		anchor.download = `da-blob-${resolved?.epoch ?? "unknown"}-${resolved?.quorumId ?? "0"}.bin`
		anchor.click()
		URL.revokeObjectURL(url)
	}

	return (
		<section className="page-section">
			<header className="page-heading">
				<div>
					<p className="eyebrow">Operations</p>
					<h1>{t("retrieve.title")}</h1>
				</div>
				<p>{t("retrieve.description")}</p>
			</header>

			<div className="panel form-stack">
				<p className="field-hint">{t("retrieve.retrieverHint")}</p>
				<p className="field-hint">{t("retrieve.hint")}</p>
				<label className="field">
					<span>{t("retrieve.storageRoot")}</span>
					<input
						onChange={(e) => {
							setStorageRoot(e.target.value)
							setDataBase64(null)
							setResolved(null)
							setError(null)
						}}
						placeholder="0x…"
						value={storageRoot}
					/>
				</label>

				{rootLooksValid && candidates.isSuccess ? (
					attempts.length > 0 ? (
						<p className="field-hint">
							{t("retrieve.derived", {
								epochs: attempts.map((a) => a.epoch).join(", "),
								quorum: attempts[0]?.quorumId ?? "0",
							})}
						</p>
					) : (
						<p className="field-hint">{t("retrieve.notIndexed")}</p>
					)
				) : null}

				<button className="primary-button" disabled={busy} onClick={() => void onRetrieve()} type="button">
					{busy ? t("retrieve.retrieving") : t("retrieve.retrieve")}
				</button>

				<details className="field-advanced" onToggle={(event) => setAdvanced(event.currentTarget.open)} open={advanced}>
					<summary>{t("retrieve.advanced")}</summary>
					<div className="form-stack">
						<p className="field-hint">{t("retrieve.advancedHint")}</p>
						<label className="field">
							<span>{t("retrieve.epoch")}</span>
							<input
								onChange={(e) => setManualEpoch(e.target.value)}
								placeholder={attempts[0]?.epoch ?? "1821"}
								value={manualEpoch}
							/>
						</label>
						<label className="field">
							<span>{t("retrieve.quorumId")}</span>
							<input
								onChange={(e) => setManualQuorumId(e.target.value)}
								placeholder={attempts[0]?.quorumId ?? "0"}
								value={manualQuorumId}
							/>
						</label>
					</div>
				</details>

				{error ? (
					<>
						<p className="status-banner status-banner--error">{error}</p>
						{rawError ? <pre className="field-hint error-detail">{rawError}</pre> : null}
					</>
				) : null}
			</div>

			{dataBase64 ? (
				<section className="panel form-stack">
					<p>
						{t("retrieve.success", {
							bytes: byteLength,
							epoch: resolved?.epoch ?? "—",
							quorum: resolved?.quorumId ?? "—",
						})}
					</p>
					<button className="secondary-button" onClick={onDownload} type="button">
						{t("retrieve.download")}
					</button>
					{preview ? (
						<label className="field">
							<span>{t("retrieve.preview")}</span>
							<textarea readOnly rows={10} value={preview} />
						</label>
					) : null}
				</section>
			) : null}
		</section>
	)
}
