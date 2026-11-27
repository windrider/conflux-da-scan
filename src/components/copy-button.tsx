import { Check, Copy } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

export interface CopyButtonProps {
	readonly value: string
	readonly label?: string
}

export function CopyButton({ value, label }: CopyButtonProps) {
	const { t } = useTranslation("common")
	const [copied, setCopied] = useState(false)

	async function copyValue(): Promise<void> {
		await navigator.clipboard.writeText(value)
		setCopied(true)
		window.setTimeout(() => setCopied(false), 1500)
	}

	return (
		<button
			aria-label={copied ? t("actions.copied") : (label ?? t("actions.copy"))}
			className="icon-button"
			onClick={() => void copyValue()}
			title={copied ? t("actions.copied") : (label ?? t("actions.copy"))}
			type="button"
		>
			{copied ? (
				<Check aria-hidden="true" size={15} strokeWidth={2} />
			) : (
				<Copy aria-hidden="true" size={15} strokeWidth={2} />
			)}
		</button>
	)
}
