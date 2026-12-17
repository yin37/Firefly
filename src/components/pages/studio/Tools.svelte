<script lang="ts">
	import { onMount } from "svelte";
	import { api, type Row } from "./studio";
	export let section: string;
	export let posts: Row[];
	type Note = { id?: number; title: string; content: string; updated_at?: string };
	let notes: Note[] = [];
	let note: Note | null = null;
	let stats: {totalViews: number; todayViews: number; top: {slug: string; count: number}[]} | undefined;
	let links: {label: string; url: string}[] = [];
	let sha = "";
	let text = "";
	let busy = false;
	let error = "";
	let message = "";
	async function run(task: () => Promise<void>) {
		busy = true;
		message = error = "";
		try { await task(); }
		catch (e) { error = String(e); }
		finally { busy = false; }
	}
	async function loadNotes() { notes = (await api("admin/notes")).notes; }
	onMount(() => {
		run(async () => {
			if (section === "私密笔记") await loadNotes();
			if (section === "阅读统计") stats = await api("admin/stats");
			if (section === "站点设置") {
				text = (await api("announce")).text;
				({links, sha} = await api("admin/shortcuts"));
			}
		});
	});
	function saveNote() {
		if (!note?.title.trim()) { error = "请填写标题"; return; }
		run(async () => {
			await api("admin/notes", note?.id ? "PUT" : "POST", note);
			note = null;
			message = "已保存笔记";
			await loadNotes();
		});
	}
	function deleteNote(id: number) {
		if (!confirm("永久删除这条笔记？")) return;
		run(async () => {
			await api("admin/notes?id=" + id, "DELETE");
			await loadNotes();
		});
	}
	function announce(value: string) {
		run(async () => {
			await api("admin/announce", "POST", { text: value });
			text = value;
			message = text ? "已发布公告" : "已撤下公告";
		});
	}
	function shortcuts() {
		run(async () => {
			sha = (await api("admin/shortcuts", "PUT", { links, sha })).sha;
			message = "已提交快捷入口，网站部署完成后生效。";
		});
	}
</script>
{#if error}<p role="alert">{error}</p>{/if}
{#if message}<p class="success" role="status">{message}</p>{/if}
<fieldset disabled={busy}>
	{#if section === "私密笔记"}
		<div class="sheet">
			{#if note}
				<input bind:value={note.title} maxlength="200" placeholder="笔记标题" aria-label="笔记标题" />
				<textarea bind:value={note.content} maxlength="50000" rows="12" placeholder="仅站长可见" aria-label="笔记正文"></textarea>
				<div class="actions"><button class="primary" on:click={saveNote}>保存笔记</button><button on:click={() => note = null}>取消</button></div>
			{:else}
				<button class="primary" on:click={() => note = {title:"",content:""}}>新建笔记</button>
				{#each notes as n}
					<div class="row"><div class="info"><strong>{n.title}</strong><small>{n.updated_at} UTC</small></div><div class="actions"><button on:click={() => note = {...n}}>编辑</button><button class="danger" on:click={() => deleteNote(n.id!)}>删除</button></div></div>
				{/each}
			{/if}
		</div>
	{:else if section === "阅读统计" && stats}
		<div class="sheet"><h2>今日 {stats.todayViews} 次 · 累计 {stats.totalViews} 次</h2>
			{#each stats.top as item}<div class="row"><span>{posts.find(p => p.slug === item.slug)?.title || item.slug}</span><strong>{item.count}</strong></div>{/each}
		</div>
	{:else if section === "站点设置"}
		<div class="sheet">
			<h2>首页快捷入口</h2>
			{#each links as link,i}
				<div class="controls"><input aria-label="入口名称" placeholder="名称" bind:value={link.label} /><input aria-label="入口网址" placeholder="/ 或 https:// 开头" bind:value={link.url} /><button on:click={() => links = links.filter((_,j) => i !== j)}>移除</button></div>
			{/each}
			<div class="actions"><button disabled={!sha} on:click={() => links = [...links,{label:"",url:""}]}>添加入口</button><button class="primary" disabled={!sha} on:click={shortcuts}>保存入口</button></div>
		</div>
		<div class="sheet">
			<h2>首页公告</h2><textarea aria-label="公告内容" bind:value={text} rows="3" maxlength="500"></textarea>
			<div class="actions"><button class="primary" disabled={!text.trim()} on:click={() => announce(text.trim())}>发布公告</button><button on:click={() => announce("")}>撤下公告</button></div>
		</div>
		<div class="sheet actions">
			<a href="/admin/?advanced=1#/collections/settings/entries/profile">个人资料 ↗</a>
			<a href="/admin/?advanced=1">高级编辑器 ↗</a>
			<a href="fireflyadmin://open">本地编辑器</a>
			<button on:click={() => run(async () => { const result = await api("admin/backup", "POST"); message = "已备份 " + result.key; })}>备份数据库</button>
		</div>
	{/if}
</fieldset>