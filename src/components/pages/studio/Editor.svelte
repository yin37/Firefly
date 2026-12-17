<script lang="ts">
	import { tick } from "svelte";
	import { marked } from "marked";
	import { api, upload, type Draft } from "./studio";
	export let draft: Draft;
	export let close: (message?: string) => void;
	const article = structuredClone(draft.article);
	let tags = article.tags.join("，");
	let text: HTMLTextAreaElement;
	let image: HTMLInputElement;
	let cover = false;
	let preview = false;
	let narrow = false;
	let busy = false;
	let message = draft.saved ? "已恢复本机草稿" : "";
	let error = "";
	let saved = draft.saved;
	let dirty = false;
	let publishDialog: HTMLDialogElement;
	let summary = "";
	let slug = "";
	let warnings: string[] = [];
	let timer: ReturnType<typeof setTimeout>;
	const templates = [
		{ name: "学习笔记", category: "学习", body: "## 学习目标\n\n## 知识点\n\n## 练习与复盘" },
		{ name: "游戏攻略", category: "阴阳师", body: "## 适用版本\n\n## 阵容配置\n\n## 操作与替代方案" },
		{ name: "资料汇总", category: "学习", body: "## 资料名称\n\n适用范围与核对日期\n\n资料 · [打开资料](https://)" },
		{ name: "日常随笔", category: "生活", body: "## 今天的记录\n\n## 一点感想" },
	];
	$: wordCount = article.body.replace(/\s/g, "").length;
	$: html = preview ? marked.parse(article.body, { async: false }) : "";
	$: generated = article.title.toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0,60);
	function save() {
		clearTimeout(timer);
		article.tags = [...new Set(tags.split(/[,，]/).map(tag => tag.trim()).filter(Boolean))];
		try {
			const current = JSON.parse(localStorage.getItem(draft.id) || "null");
			if ((current?.saved || 0) !== saved) {
				const id = crypto.randomUUID();
				draft.id = draft.id.slice(0, draft.id.lastIndexOf(":") + 1) + id;
				window.history.replaceState(null, "", "/manage/?draft=" + id);
			}
			const now = Math.max(Date.now(), saved + 1);
			localStorage.setItem(draft.id, JSON.stringify({ id: draft.id, article, saved: now }));
			saved = now;
			dirty = false;
			message = "已存本机 · " + new Date().toLocaleTimeString();
		} catch { error = "本机存储不可用，请复制正文留存。"; }
	}
	function change() {
		dirty = true;
		message = "正在保存…";
		clearTimeout(timer);
		timer = setTimeout(save, 350);
	}
	function leave() {
		if (dirty) save();
		if (!dirty || confirm("草稿保存失败，仍要离开吗？")) close();
	}
	function keys(event: KeyboardEvent) {
		if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
			event.preventDefault();
			if (!busy) save();
		}
	}
	function template(index: number) {
		const item = templates[index];
		if (!item) return;
		if (article.body.trim() && !confirm("将模板追加到正文末尾？")) return;
		article.body += (article.body ? "\n\n" : "") + item.body;
		article.category ||= item.category;
		change();
	}
	async function insert(before: string, after = "", placeholder = "") {
		const start = text.selectionStart;
		const end = text.selectionEnd;
		const selection = article.body.slice(start, end) || placeholder;
		article.body = article.body.slice(0,start) + before + selection + after + article.body.slice(end);
		change();
		await tick();
		text.focus();
		text.setSelectionRange(start + before.length, start + before.length + selection.length);
	}
	async function addImage(file: File, asCover: boolean) {
		const alt = asCover ? "" : prompt("图片说明", file.name.replace(/\.[^.]+$/, ""));
		if (alt === null || !confirm("图片将立即上传到公开仓库，继续吗？")) return;
		busy = true;
		error = "";
		try {
			const path = await upload(file);
			if (asCover) article.image = path;
			else await insert("\n![" + alt.replace(/[\[\]]/g, "") + "](" + path + ")\n");
			save();
		} catch (e) { error = String(e); }
		finally { busy = false; }
	}
	function paste(e: ClipboardEvent) {
		const file = e.clipboardData?.files[0];
		if (file?.type.startsWith("image/")) {
			e.preventDefault();
			addImage(file,false);
		}
	}
	function review() {
		error = "";
		save();
		slug = article.slug.trim() || generated;
		if (!article.title.trim() || !article.body.trim() || !article.published || !slug) {
			error = "请补齐标题、正文、日期和文章网址。";
			return;
		}
		summary = article.description.trim();
		if (!summary && !article.hidden && !article.protected) summary = article.body
			.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
			.replace(/https?:\/\/\S+|<[^>]*>|[#>*_~]/g, "").replace(/\s+/g, " ").trim().slice(0,96);
		warnings = [];
		if (/!\[\]\(/.test(article.body)) warnings.push("有图片还没写说明");
		if (/^### /m.test(article.body) && !/^## /m.test(article.body)) warnings.push("三级标题前缺少二级标题");
		if (wordCount > 600 && !/^## /m.test(article.body)) warnings.push("长文建议添加章节标题");
		if (/\]\(https?:\/\/\)/.test(article.body)) warnings.push("有链接尚未填写网址");
		publishDialog.showModal();
	}
	async function publish() {
		busy = true;
		publishDialog.close();
		try {
			await api("admin/article", "PUT", { ...article, slug, description: summary });
			try {
				if (JSON.parse(localStorage.getItem(draft.id) || "null")?.saved === saved) localStorage.removeItem(draft.id);
			} catch { /* Publishing succeeded even when storage is unavailable. */ }
			close("《" + article.title + "》已提交到仓库，网站部署完成后生效。");
		} catch (e) { error = String(e); }
		finally { busy = false; }
	}
</script>
<svelte:window on:keydown={keys} on:pagehide={() => { if (dirty) save(); }} />
<main class="editor" class:previewing={preview}>
	<header>
		<button disabled={busy} on:click={leave}>← 返回</button>
		<div class="actions">
			<button disabled={busy} on:click={save}>存草稿</button>
			<button disabled={busy} aria-pressed={preview} on:click={() => preview = !preview}>{#if preview}<span class="desktop-mode">文章设置</span><span class="mobile-mode">编辑</span>{:else}预览{/if}</button>
			<button class="primary" disabled={busy} on:click={review}>{article.sha && !article.draft ? "更新" : "发布"}</button>
		</div>
	</header>
	<div class="row status"><small>{wordCount} 字{article.protected ? " · 密码保护" : ""}{article.hidden ? " · 仅链接" : ""}</small><small role="status">{busy ? "正在提交…" : message}</small></div>
	{#if error}<p role="alert">{error}</p>{/if}
	<fieldset disabled={busy} on:input={change}>
		<div class="writing sheet">
			<input class="headline" aria-label="文章标题" placeholder="文章标题" bind:value={article.title} />
			<div class="format">
				<select aria-label="写作模板" on:change={e => { template(e.currentTarget.selectedIndex - 1); e.currentTarget.selectedIndex = 0; }}>
					<option>模板</option>{#each templates as t}<option>{t.name}</option>{/each}
				</select>
				<button on:click={() => insert("\n## ","\n","章节标题")}>标题</button>
				<button on:click={() => insert("**","**","粗体文字")}><b>加粗</b></button>
				<button on:click={() => insert("\n- ","","列表项")}>列表</button>
				<button on:click={() => insert("\n> ","","引用")}>引用</button>
				<button on:click={() => { const url = prompt("输入网址"); if (url) insert("[","](" + url + ")","打开链接"); }}>链接</button>
				<button on:click={() => { cover = false; image.click(); }}>插图</button>
				<input hidden type="file" accept="image/jpeg,image/png,image/webp" bind:this={image} on:change={() => { if (image.files?.[0]) addImage(image.files[0],cover); image.value = ""; }} />
			</div>
			<textarea class="body" aria-label="正文" bind:this={text} bind:value={article.body} on:paste={paste} placeholder="开始写作，支持 Markdown 和粘贴图片…"></textarea>
		</div>
		<div class="sheet properties">
			<h2>文章设置</h2>
			<label>分类<input placeholder="例如 学习" bind:value={article.category} /></label>
			<label>标签<input placeholder="用逗号分隔" bind:value={tags} /></label>
			<label>摘要<textarea rows="3" placeholder="公开文章留空自动生成" bind:value={article.description}></textarea></label>
			<label>文章网址<input bind:value={article.slug} disabled={!!article.sha} placeholder={generated || "根据标题生成"} /></label>
			<label>发布日期<input type="date" bind:value={article.published} /></label>
			<label>系列<input bind:value={article.series} /></label>
			<div class="actions"><label class="check"><input type="checkbox" bind:checked={article.pinned} />置顶</label><label class="check"><input type="checkbox" bind:checked={article.hidden} />仅链接可见</label></div>
			<label>封面<input bind:value={article.image} placeholder="图片地址" /></label>
			<button on:click={() => { cover = true; image.click(); }}>上传封面</button>
			{#if article.sha}<a target="_blank" rel="noopener" href={"/admin/?advanced=1#/collections/posts/entries/" + encodeURIComponent(article.slug)}>高级设置与权限 ↗</a>{/if}
		</div>
		{#if preview}
			<div class="sheet preview" class:narrow>
				<button on:click={() => narrow = !narrow}>{narrow ? "宽屏预览" : "手机预览"}</button>
				<h1>{article.title}</h1>
				<small>Markdown 排版预览{article.mdx ? " · MDX 组件以上线效果为准" : ""}</small>
				<iframe title="正文预览" sandbox="" srcdoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src \'self\' https:; style-src \'unsafe-inline\'"><style>body{font:17px/1.9 system-ui;color:#203448;overflow-wrap:anywhere;margin:0}img,video{max-width:100%}pre{overflow:auto;background:#eff5fa;padding:12px}a{color:#106c65}</style>'+html}></iframe>
			</div>
		{/if}
	</fieldset>
</main>
<dialog bind:this={publishDialog}>
	<h2>确认发布《{article.title}》</h2>
	<p>将提交到公开仓库 · {article.hidden ? "仅链接可见" : "在文章列表显示"}{article.protected ? " · 保留阅读密码" : ""}</p>
	<small>/posts/{slug}/</small>
	{#if summary}<p>{summary}</p>{/if}
	{#each warnings as warning}<p class="danger">{warning}</p>{/each}
	<div class="actions"><button on:click={() => publishDialog.close()}>继续编辑</button><button class="primary" on:click={publish}>确认发布</button></div>
</dialog>
