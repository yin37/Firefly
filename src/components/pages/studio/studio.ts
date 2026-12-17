export type Article = {
	slug: string;
	sha: string;
	title: string;
	category: string;
	description: string;
	tags: string[];
	image: string;
	series: string;
	published: string;
	body: string;
	pinned: boolean;
	hidden: boolean;
	protected: boolean;
	draft: boolean;
	mdx?: boolean;
};
export type Row = Pick<Article, "slug" | "title" | "published" | "category" | "hidden" | "draft" | "protected" | "pinned"> & {
	updated: string;
	deleted: boolean;
};
export type Draft = { id: string; article: Article; saved: number };

export async function api(path: string, method = "GET", body?: unknown): Promise<any> {
	const image = body instanceof Blob;
	const response = await fetch("/api/" + path, {
		method,
		cache: "no-store",
		headers: { "Content-Type": image ? body.type : "application/json" },
		body: image ? body : JSON.stringify(body),
	});
	const data = await response.json().catch(() => null);
	if (!response.ok || !data) throw new Error(data?.error || "读取失败，请稍后重试");
	return data;
}

export function blank(): Article {
	const published = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
	return { sha: "", slug: "", title: "", category: "", description: "", image: "", series: "",
		published, tags: [], body: "", hidden: false, pinned: false, protected: false, draft: true };
}

export async function upload(file: File): Promise<string> {
	const bitmap = await createImageBitmap(file);
	const ratio = Math.min(1, 1600 / bitmap.width);
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(bitmap.width * ratio);
	canvas.height = Math.round(bitmap.height * ratio);
	canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.88));
	if (blob?.type !== "image/webp") throw new Error("当前浏览器无法生成 WebP，请换用其他浏览器");
	const result = await api("admin/image", "POST", blob);
	return result.path.slice("public".length);
}
