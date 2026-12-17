<script lang="ts">
	import { onMount } from "svelte";
	import { api, blank, type Draft, type Row } from "./studio";
	import Editor from "./Editor.svelte";
	import Tools from "./Tools.svelte";
	import Versions from "./Versions.svelte";

	const sections = ["文章", "本机草稿", "私密笔记", "站点设置", "阅读统计"];
	const filters = ["全部", "已发布", "仓库草稿", "仅链接", "回收站"];
	let section = "文章";
	let filter = "已发布";
	let order = "最近更新";
	let search = "";
	let status = "正在确认登录状态…";
	let login = "/login/";
	let prefix = "";
	let posts: Row[] = [];
	let drafts: Draft[] = [];
	let editor: Draft | null = null;
	let historySlug = "";
	let views: Record<string,number> = {};
	let loading = true;
	let busy = false;
	let error = "";
	let notice = "";
	let loadId = 0;
	function state(post: Row) {
		if (post.deleted) return "回收站";
		if (post.draft) return "仓库草稿";
		return post.hidden ? "仅链接" : "已发布";
	}
	$: shown = posts.filter(p => (filter === "全部" ? !p.deleted : filter === state(p)) &&
		[p.title, p.slug, p.category].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
		.sort((a,b) => {
			if (order === "阅读量") return (views[b.slug] || 0) - (views[a.slug] || 0);
			if (order === "发布日期") return b.published.localeCompare(a.published);
			return (b.updated || b.published).localeCompare(a.updated || a.published);
		});
	function listDrafts() {
		drafts = [];
		try {
			for (const key of Object.keys(localStorage)) {
				if (!key.startsWith(prefix)) continue;
				const draft = JSON.parse(localStorage.getItem(key)!);
				if (draft?.article && draft.id === key) drafts.push(draft);
			}
			drafts = drafts.sort((a,b) => b.saved - a.saved);
		} catch { error = "读取本机草稿失败，请检查浏览器存储设置。"; }
	}
	function remove(draft: Draft) {
		if (confirm("删除本机的这份草稿？")) {
			localStorage.removeItem(draft.id);
			listDrafts();
		}
	}
	async function refresh() {
		const id = ++loadId;
		error = "";
		loading = true;
		try {
			const result = await api("admin/posts");
			if (id === loadId) posts = result.posts;
		} catch (e) { if (id === loadId) error = String(e); }
		finally { if (id === loadId) loading = false; }
	}
	function open(draft: Draft) {
		notice = "";
		editor = draft;
		window.history.replaceState(null, "", "/manage/?draft=" + encodeURIComponent(draft.id.slice(prefix.length)));
		window.scrollTo(0,0);
	}
	async function write(slug = "") {
		busy = true;
		error = "";
		try {
			const article = slug ? await api("admin/article?slug=" + encodeURIComponent(slug)) : blank();
			open({ id: prefix + crypto.randomUUID(), article, saved: 0 });
		} catch (e) { error = String(e); }
		finally { busy = false; }
	}
	function close(message = "") {
		editor = null;
		window.history.replaceState(null, "", "/manage/");
		listDrafts();
		if (message) {
			notice = message;
			section = "文章";
			filter = "全部";
			search = "";
			refresh();
		}
		window.scrollTo(0,0);
	}
	async function trash(post: Row, permanent = false) {
		const action = permanent ? "彻底删除" : post.deleted ? "恢复" : "移入回收站";
		if (!confirm(action + "《" + post.title + "》？")) return;
		if (permanent && !confirm("再次确认，仓库中的文章文件将被删除。")) return;
		busy = true;
		try {
			await api(permanent ? "admin/delete-article" : "admin/set-deleted", "POST", { slug: post.slug, deleted: !post.deleted });
			notice = "已" + action + "，网站将在部署完成后更新。";
			await refresh();
		} catch (e) { error = String(e); }
		finally { busy = false; }
	}
	onMount(() => {
		login += "?redirect=" + encodeURIComponent(location.pathname + location.search);
		api("auth/me").then(({user}) => {
			if (!user?.isAdmin) {
				status = user ? "当前账号没有管理权限，请换用站长账号。" : "请用站长账号登录，继续写作和管理文章。";
				return;
			}
			prefix = "yin:studio:" + user.email + ":";
			listDrafts();
			const params = new URLSearchParams(location.search);
			const draft = drafts.find(d => d.id === prefix + params.get("draft"));
			if (draft) open(draft);
			else if (params.has("new") || params.get("edit")) write(params.get("edit") || "");
			refresh();
			api("admin/views").then(data => views = Object.fromEntries(data.views.map((v: { slug: string; count: number }) => [v.slug, v.count]))).catch(() => {});
		}).catch(() => status = "登录状态读取失败，请刷新重试。");
	});
</script>

{#if !prefix}
	<main class="gate sheet">
		<img alt="" src="/favicon/firefly-32.png" width="32" height="32" />
		<h1>小音的创作工作台</h1>
		<p role="status">{status}</p>
		<div class="actions"><a class="primary" href={login}>登录工作台</a><a href="/">回到博客</a></div>
	</main>
{:else if editor}
	<Editor draft={editor} {close} />
{:else}
	<div class="studio">
		<aside>
			<a class="brand" href="/"><img src="/favicon/firefly-32.png" width="28" height="28" alt="" />小音的博客</a>
			<button class="primary" disabled={busy} on:click={() => write()}>＋ 写文章</button>
			<nav aria-label="工作台">
				{#each sections as name}
					<button aria-pressed={section === name} on:click={() => { section = name; notice = ""; }}>{name}{name === "本机草稿" ? " · " + drafts.length : ""}</button>
				{/each}
			</nav>
			<a class="quiet" href="/" target="_blank" rel="noopener">查看博客 ↗</a>
		</aside>
		<main>
			<header><h1>{section}</h1>
				{#if section === "文章"}<button disabled={loading} on:click={refresh}>刷新列表</button>{/if}
			</header>
			{#if notice}<p class="success" role="status">{notice}</p>{/if}
			{#if section === "文章" || section === "本机草稿"}
				{#if error}<p role="alert">{error}</p>{/if}
				{#if section === "文章"}
					{#if drafts.length}
						<div class="row resume"><span>上次写到 <strong>{drafts[0].article.title || "无标题"}</strong></span><button on:click={() => open(drafts[0])}>继续写</button></div>
					{/if}
					<div class="controls">
						<input type="search" aria-label="搜索文章" placeholder="搜索标题、分类或路径" bind:value={search} />
						<select aria-label="排序" bind:value={order}><option>最近更新</option><option>发布日期</option><option>阅读量</option></select>
					</div>
					<div class="tabs">
						{#each filters as name}
							<button aria-pressed={filter === name} on:click={() => filter = name}>{name}</button>
						{/each}
					</div>
					<div class="sheet">
						{#if loading}<p>正在同步仓库文章…</p>
						{:else}
							{#each shown as post}
								<div class="row">
									<div class="info">
										<strong>{post.title}</strong>
										<small>{state(post)}{post.protected ? " · 密码保护" : ""}{post.pinned ? " · 置顶" : ""} · {post.category || "未分类"} · {post.updated || post.published} · {views[post.slug] ?? "—"} 阅读</small>
									</div>
									<div class="actions">
										{#if !post.deleted}
											<button class="tint" disabled={busy} on:click={() => write(post.slug)}>编辑</button>
											<button on:click={() => historySlug = post.slug}>历史版本</button>
										{/if}
										<button disabled={busy} on:click={() => trash(post)}>{post.deleted ? "恢复" : "移入回收站"}</button>
										{#if post.deleted}<button class="danger" disabled={busy} on:click={() => trash(post,true)}>彻底删除</button>{/if}
									</div>
								</div>
							{:else}<p>没有符合条件的文章。</p>{/each}
						{/if}
					</div>
				{:else}
					<div class="sheet">
						{#each drafts as draft}
							<div class="row">
								<div class="info"><strong>{draft.article.title || "无标题"}</strong><small>{new Date(draft.saved).toLocaleString()} · 此浏览器</small></div>
								<div class="actions"><button class="tint" on:click={() => open(draft)}>继续写</button><button on:click={() => remove(draft)}>删除</button></div>
							</div>
						{:else}<p>写作时会自动保存在此浏览器。</p>{/each}
					</div>
				{/if}
			{:else}
				{#key section}<Tools {section} {posts} />{/key}
			{/if}
		</main>
	</div>
	{#if historySlug}<Versions slug={historySlug} close={(saved) => { historySlug = ""; if (saved) close("已恢复正文，等待网站部署。"); }} />{/if}
{/if}
