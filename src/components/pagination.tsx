import { Link } from "@tanstack/react-router"

export interface PaginationProps {
	readonly page: number
	readonly totalPages: number
	readonly to: string
	/** 额外的查询参数（如 tab / root），翻页时需要保留。 */
	readonly search?: Record<string, unknown>
}

export function Pagination({ page, totalPages, to, search }: PaginationProps) {
	if (totalPages <= 1) {
		return null
	}

	const withPage = (target: number) => ({ ...(search ?? {}), page: target })

	return (
		<nav aria-label="Pagination" className="pagination">
			{page > 1 ? (
				<Link search={withPage(page - 1)} to={to}>
					上一页
				</Link>
			) : (
				<span aria-disabled="true">上一页</span>
			)}
			<span aria-live="polite">
				{page} / {totalPages}
			</span>
			{page < totalPages ? (
				<Link search={withPage(page + 1)} to={to}>
					下一页
				</Link>
			) : (
				<span aria-disabled="true">下一页</span>
			)}
		</nav>
	)
}
