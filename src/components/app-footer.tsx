import { LanguageSelect } from "./language-select"

export function AppFooter() {
	return (
		<footer className="app-footer">
			<div className="app-container app-footer__inner">
				<p translate="no">Conflux DA Scan · local eSpace dev</p>
				<LanguageSelect />
			</div>
		</footer>
	)
}
