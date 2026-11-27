import { createRootRoute, type ErrorComponentProps, Link, Outlet } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { AppFooter } from "../components/app-footer"
import { AppHeader } from "../components/app-header"

function RootLayout() {
	const { t } = useTranslation("common")
	return (
		<div className="app-shell">
			<a className="skip-link" href="#main-content">
				{t("skipToContent")}
			</a>
			<AppHeader />
			<main className="app-container app-main" id="main-content" tabIndex={-1}>
				<Outlet />
			</main>
			<AppFooter />
		</div>
	)
}

function NotFoundPage() {
	const { t } = useTranslation("common")
	return (
		<section className="not-found">
			<p className="eyebrow">404</p>
			<h1>{t("routes.notFoundTitle")}</h1>
			<p>{t("routes.notFoundDescription")}</p>
			<Link className="secondary-button not-found__home" to="/">
				{t("actions.returnHome")}
			</Link>
		</section>
	)
}

function RouteErrorPage({ error }: ErrorComponentProps) {
	const { t } = useTranslation("common")
	return (
		<section className="not-found">
			<p className="eyebrow">{t("routes.errorEyebrow")}</p>
			<h1>{t("routes.errorTitle")}</h1>
			<p>{error.message || t("routes.errorMessage")}</p>
			<Link className="secondary-button" to="/">
				{t("actions.returnHome")}
			</Link>
		</section>
	)
}

export const Route = createRootRoute({
	component: RootLayout,
	errorComponent: RouteErrorPage,
	notFoundComponent: NotFoundPage,
})
