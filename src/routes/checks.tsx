import { createFileRoute } from "@tanstack/react-router"
import { ChecksPage } from "../features/checks/checks-page"

export const Route = createFileRoute("/checks")({
	component: ChecksPage,
})
