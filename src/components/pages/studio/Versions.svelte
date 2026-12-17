<script lang="ts">
	import { onMount } from "svelte";
	import { api } from "./studio";
	export let slug: string;
	export let close: (saved: boolean) => void;
	let dialog: HTMLDialogElement;
	let versions: {id: string; date: string}[] = [];
	let selected = "";
	let current = "";
	let body = "正在读取…";
	let error = "";
	let busy = false;
	async function preview(revision: string) {
		selected = revision;
		current = error = "";
		body = "正在读取…";
		try {
			const data = await api("admin/revisions", "POST", { slug, revision });
			if (revision !== selected) return;
			current = data.current;
			body = data.body;
		} catch (e) { if (revision === selected) { error = String(e); body = ""; } }
	}
	async function restore() {
		if (!confirm("恢复所选版本的正文？标题和权限沿用当前设置。")) return;
		busy = true;
		try {
			await api("admin/revisions", "POST", { slug, revision: selected, restore: current });
			close(true);
		} catch (e) { error = String(e); }
		finally { busy = false; }
	}
	onMount(() => {
		dialog.showModal();
		api("admin/revisions", "POST", {slug}).then(data => {
			versions = data.versions;
			if (versions.length) preview(versions[0].id);
			else body = "暂无记录";
		}).catch(e => { error = String(e); body = ""; });
	});
</script>
<dialog bind:this={dialog} on:cancel|preventDefault={() => { if (!busy) close(false); }}>
	<h2>历史版本 · {slug}</h2>
	<select aria-label="历史版本" disabled={busy} on:change={e => preview(e.currentTarget.value)}>
		{#each versions as v}<option value={v.id}>{new Date(v.date).toLocaleString()} · {v.id.slice(0,8)}</option>{/each}
	</select>
	<textarea aria-label="历史正文" rows="12" readonly value={body}></textarea>
	{#if error}<p role="alert">{error}</p>{/if}
	<div class="actions"><button disabled={busy} on:click={() => close(false)}>关闭</button><button class="primary" disabled={busy || !current || selected === versions[0]?.id} on:click={restore}>恢复此版正文</button></div>
</dialog>