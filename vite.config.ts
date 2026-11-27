import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { nodePolyfills } from "vite-plugin-node-polyfills"

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), "")
	const proxyTarget = `http://127.0.0.1:${env.DA_PROXY_PORT || "8787"}`

	return {
		plugins: [
			tanstackRouter({ target: "react" }),
			nodePolyfills({
				include: ["buffer", "crypto", "events", "stream", "util"],
			}),
			tailwindcss(),
			react(),
		],
		server: {
			// 允许用公网 IP / 任意域名访问（Vite 默认会拦非 localhost 的 Host 头）。
			// 仅用于本地开发演示，不要在有真实数据的环境里这样放开。
			allowedHosts: true,
			proxy: {
				"/api/da": {
					changeOrigin: true,
					target: proxyTarget,
				},
				// 远程开发时浏览器在本地，127.0.0.1:8545 指向的不是这台机器，
				// 因此链上 RPC 也走同源代理。
				"/api/rpc": {
					changeOrigin: true,
					target: `http://127.0.0.1:${env.DA_RPC_PORT || "8545"}`,
					rewrite: (path) => path.replace(/^\/api\/rpc/, "/"),
				},
			},
		},
	}
})
