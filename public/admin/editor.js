// Sveltia 通过 Immutable Map 提交文章，批量操作和普通编辑都走同一入口。
window.CMS.registerEventListener({
	name: "preSave",
	handler({ entry }) {
		if (entry.get("collection") !== "posts") return entry;
		const data = entry.get("data");
		const body = data.get("body") || "";
		const summary = body
			.replace(/![^\n]*?\]\([^)]*\)/g, "")
			.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
			.replace(/https?:\/\/\S+|<[^>]*>|[#>*_~]/g, "")
			.replace(/\s+/g, " ").trim().slice(0, 96);
		const warnings = [];
		if (/!\[\]\(/.test(body)) warnings.push("图片缺少说明");
		if (/^### /m.test(body) && !/^## /m.test(body)) warnings.push("三级标题前缺少二级标题");
		if (body.length > 600 && !/^## /m.test(body)) warnings.push("长文缺少章节标题");
		if (!data.get("description") && !summary) warnings.push("无法自动提取摘要");
		if (!data.get("draft") && warnings.length && !confirm(warnings.join("\n") + "\n仍要保存吗？")) {
			throw new Error("已取消保存，可继续编辑。");
		}
		if (!data.get("description") && summary && !data.get("password") && !data.get("hidden")) {
			entry = entry.setIn(["data", "description"], summary);
		}
		const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
		return entry.setIn(["data", "updated"], today);
	},
});
