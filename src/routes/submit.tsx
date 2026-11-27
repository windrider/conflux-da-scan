import { createFileRoute } from "@tanstack/react-router"
import { SubmitPage } from "../features/submit/submit-page"

export const Route = createFileRoute("/submit")({
	component: SubmitPage,
})
