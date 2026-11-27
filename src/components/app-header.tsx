import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

export function AppHeader() {
	const { t } = useTranslation("common")
	return (
		<header className="app-header">
			<div className="app-container app-header__inner">
				<Link aria-label={t("brand")} className="brand" to="/">
					<span aria-hidden="true" className="brand__mark">
						<img alt="" height={24} src="/espace-icon.svg" width={24} />
					</span>
					<span translate="no">{t("brand")}</span>
				</Link>
				<nav aria-label={t("nav.aria")} className="primary-nav">
					<Link activeOptions={{ exact: true }} activeProps={{ "aria-current": "page" }} to="/">
						{t("nav.overview")}
					</Link>
					<Link activeProps={{ "aria-current": "page" }} search={{ page: 1 }} to="/blobs">
						{t("nav.blobs")}
					</Link>
					<Link activeProps={{ "aria-current": "page" }} search={{ page: 1, tab: "DataUpload" }} to="/events">
						{t("nav.events")}
					</Link>
					<Link activeProps={{ "aria-current": "page" }} to="/checks">
						{t("nav.checks")}
					</Link>
					<Link activeProps={{ "aria-current": "page" }} to="/submit">
						{t("nav.submit")}
					</Link>
					<Link activeProps={{ "aria-current": "page" }} to="/retrieve">
						{t("nav.retrieve")}
					</Link>
				</nav>
				<div className="network-badge" title={t("network.current")}>
					<span aria-hidden="true" />
					{t("network.short")}
				</div>
			</div>
		</header>
	)
}
