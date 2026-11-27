import { createFileRoute, redirect } from "@tanstack/react-router"

// 「DA 节点」已并入「环境状态」页，旧链接直接跳过去，避免演示时点到死链。
export const Route = createFileRoute("/nodes")({
	beforeLoad: () => {
		throw redirect({ to: "/checks" })
	},
})
