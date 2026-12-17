export {};

type Item = { url: string; title: string; offset?: number; done?: boolean };
const panel = document.querySelector<HTMLDialogElement>("#reader-panel")!;
const settings = panel.querySelector<HTMLFormElement>("#reader-settings")!;
const list = panel.querySelector<HTMLElement>("#reader-list")!;
const root = document.documentElement;

function load<T>(key: string, fallback: T): T {
	try { return JSON.parse(localStorage.getItem("yin:" + key) || "null") ?? fallback; }
	catch { return fallback; }
}
function store(key: string, value: unknown) {
	try { localStorage.setItem("yin:" + key, JSON.stringify(value)); }
	catch { /* Storage may be unavailable in private browsing. */ }
}
function action(label: string, handler: () => void) {
	const button = document.createElement("button");
	button.type = "button";
	button.textContent = label;
	button.addEventListener("click", handler);
	return button;
}
const fields = settings.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input,select");
const initial = load<Record<string,string>>("settings", {});
for (const field of fields) {
	if (!(field.name in initial)) continue;
	if (field instanceof HTMLInputElement && field.type === "checkbox") field.checked = initial[field.name] === "on";
	else field.value = initial[field.name];
}
function applySettings() {
	const values: Record<string,string> = {};
	for (const field of fields) {
		if (field instanceof HTMLInputElement && field.type === "checkbox") {
			root.classList.toggle("reader-" + field.name, field.checked);
			values[field.name] = field.checked ? "on" : "off";
		} else {
			const unit = field.name === "size" ? "px" : ["opacity", "brightness"].includes(field.name) ? "%" : "";
			root.style.setProperty("--reader-" + field.name, field.value + unit);
			values[field.name] = field.value;
		}
	}
	store("settings", values);
}
settings.addEventListener("input", applySettings);
settings.addEventListener("reset", () => requestAnimationFrame(applySettings));
settings.addEventListener("submit", e => e.preventDefault());
applySettings();

function absolute(url: string) { return new URL(url, location.origin).href; }
function items(key: string) {
	return load<Item[]>(key, []).filter(item => {
		try { return new URL(item.url).protocol === "https:" || new URL(item.url).origin === location.origin; }
		catch { return false; }
	});
}
function refreshButtons() {
	const saved = items("saved");
	const recent = items("history");
	for (const button of document.querySelectorAll<HTMLElement>("[data-save]")) {
		const active = saved.some(item => item.url === absolute(button.dataset.save!));
		button.textContent = active ? "已收藏" : "收藏";
		button.setAttribute("aria-pressed", String(active));
	}
	for (const marker of document.querySelectorAll<HTMLElement>("[data-read]")) {
		const record = recent.find(item => item.url === absolute(marker.dataset.read!));
		marker.textContent = record ? record.done ? "已读" : "读过" : "";
	}
}
function showPanel(key: string) {
	const preferences = key === "settings";
	panel.querySelector("strong")!.textContent = preferences ? "阅读与外观" : key === "saved" ? "我的收藏" : "最近阅读";
	settings.hidden = !preferences;
	list.hidden = preferences;
	list.replaceChildren();
	if (!preferences) {
		const rows = items(key);
		if (!rows.length) list.textContent = key === "saved" ? "点文章或资料旁的「收藏」，就能在这里找到它。" : "还没有阅读记录。";
		for (const item of rows) {
			const row = document.createElement("div");
			const link = document.createElement("a");
			link.textContent = item.title;
			link.href = item.url;
			if (link.origin !== location.origin) { link.target = "_blank"; link.rel = "noopener noreferrer"; }
			if (key === "history" && item.offset && !item.done && link.origin === location.origin) {
				const hint = document.createElement("small");
				hint.textContent = "从上次位置继续";
				link.append(hint);
				link.hash = "resume-reading";
			}
			link.onclick = () => panel.close();
			row.append(link, action("移除", () => {
				store(key, items(key).filter(row => row.url !== item.url));
				showPanel(key);
				refreshButtons();
			}));
			list.append(row);
		}
		if (rows.length && key === "history") list.append(action("清空记录", () => {
			store(key, []);
			showPanel(key);
			refreshButtons();
		}));
	}
	if (!panel.open) panel.showModal();
}

function decorateResources(body: HTMLElement) {
	const headings = [...body.querySelectorAll<HTMLElement>("h2[id]")];
	const nav = document.createElement("nav");
	nav.className = "reader-actions";
	nav.dataset.pagefindIgnore = "";
	for (const heading of headings) {
		const link = document.createElement("a");
		link.href = "#" + encodeURIComponent(heading.id);
		link.textContent = heading.textContent.replace(/#$/, "").split(" · ")[0];
		nav.append(link);
	}
	if (headings.length > 1 && headings.length <= 6) body.before(nav);
	for (const link of body.querySelectorAll<HTMLAnchorElement>("p > a[href]")) {
		const id = link.hostname === "www.bilibili.com" && link.pathname.match(/^\/video\/(BV[\da-zA-Z]+)/)?.[1];
		if (!id && !["www.kdocs.cn", "docs.qq.com"].includes(link.hostname)) continue;
		const row = link.parentElement!;
		const heading = headings.filter(h => h.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
		const title = heading?.textContent.replace(/#$/, "") || link.innerText;
		row.classList.add("resource-line");
		link.target = "_blank";
		link.rel = "noopener noreferrer";
		const controls = document.createElement("span");
		controls.className = "reader-actions";
		const copy = action("复制链接", async () => {
			try { await navigator.clipboard.writeText(link.href); copy.textContent = "已复制"; }
			catch { window.prompt("复制链接", link.href); }
			setTimeout(() => copy.textContent = "复制链接", 1600);
		});
		const save = document.createElement("button");
		save.dataset.save = link.href;
		save.dataset.label = title;
		controls.append(copy, save);
		if (id) {
			let frame: HTMLIFrameElement | undefined;
			let pausedMusic = false;
			const play = action("在线播放", () => {
				if (frame) {
					frame.remove();
					delete play.dataset.playingCourse;
					frame = undefined;
                    const player = window.__fireflyMusic;
                    if (pausedMusic && player && !player.getState().isPlaying && root.classList.contains("reader-resume")) player.togglePlay();
					play.textContent = "在线播放";
					return;
				}
				document.querySelector<HTMLButtonElement>("[data-playing-course]")?.click();
				const music = window.__fireflyMusic;
                pausedMusic = !!music?.getState().isPlaying;
                if (pausedMusic) music?.togglePlay();
                frame = document.createElement("iframe");
				frame.title = title;
				frame.allowFullscreen = true;
				frame.allow = "autoplay; fullscreen; picture-in-picture";
				frame.src = "https://player.bilibili.com/player.html?bvid=" + id + "&autoplay=1&high_quality=1";
				row.after(frame);
				play.dataset.playingCourse = "";
				play.textContent = "收起视频";
			});
			const key = "lesson:" + id;
			const done = action("", () => {
				store(key, !load(key, false));
				done.textContent = load(key, false) ? "已学完 ✓" : "标记学完";
			});
			done.textContent = load(key, false) ? "已学完 ✓" : "标记学完";
			controls.prepend(play);
			controls.append(done);
		}
		row.append(controls);
	}
	for (const img of body.querySelectorAll<HTMLImageElement>('img[src^="/images/"]')) {
		if (!img.alt || img.closest("a[href]:not([data-fancybox])")) continue;
		const link = document.createElement("a");
		link.textContent = "查看原图 · " + img.alt;
		link.href = img.src;
		link.target = "_blank";
		link.rel = "noopener";
		link.className = "original-image";
		img.closest("figure,p")?.after(link);
	}
}

let active: Item | undefined;
function initialize() {
	const container = document.querySelector<HTMLElement>("[data-public-title]");
	const body = container?.querySelector<HTMLElement>(".markdown-content");
	active = undefined;
	if (container && body) {
		if (!body.dataset.enhanced) {
			body.dataset.enhanced = "true";
			decorateResources(body);
		}
		if (root.classList.contains("reader-track")) {
			const url = absolute(location.pathname);
			const records = items("history");
			const previous = records.find(item => item.url === url);
			active = { ...previous, url, title: container.dataset.publicTitle! };
			store("history", [active, ...records.filter(item => item.url !== url)].slice(0, 40));
			if (previous?.offset && !location.hash && !container.querySelector("[data-resume]")) {
				const resume = action("继续阅读", () => scrollTo({top: previous.offset}));
				resume.dataset.resume = "";
				container.querySelector("[data-article-tools]")?.append(resume);
			}
		}
	}
	refreshButtons();
	resumeReading();
}
function resumeReading() {
	if (location.hash !== "#resume-reading" || !active?.offset) return;
	const record = active;
	const top = active.offset;
	requestAnimationFrame(() => requestAnimationFrame(() => {
		if (active !== record || location.hash !== "#resume-reading") return;
		history.replaceState(history.state, "", location.pathname + location.search);
		window.scrollTo({ top, behavior: "instant" });
	}));
}
window.addEventListener("hashchange", resumeReading);
let lastScroll = scrollY;
let progressTimer = 0;
window.addEventListener("scroll", () => {
	const tools = document.querySelector(".floating-controls-container");
	if (Math.abs(scrollY - lastScroll) > 5) {
		tools?.classList.toggle("scrolling-down", scrollY > lastScroll && scrollY > 80);
		lastScroll = scrollY;
	}
	const article = active;
	if (!article || !root.classList.contains("reader-track") || scrollY < 120) return;
	clearTimeout(progressTimer);
	progressTimer = window.setTimeout(() => {
		if (active !== article || absolute(location.pathname) !== article.url) return;
		const bottom = document.querySelector(".markdown-content")?.getBoundingClientRect().bottom;
		article.offset = scrollY;
		if (bottom && bottom <= innerHeight) article.done = true;
		store("history", items("history").map(row => row.url === article.url ? article : row));
	}, 250);
}, {passive: true});

document.addEventListener("click", event => {
	if (!(event.target instanceof Element)) return;
	const button = event.target.closest("button");
	if (!button) {
		const card = event.target.closest(".post-card-wrapper");
		if (card && !event.target.closest("a,input,select") && !getSelection()?.toString()) card.querySelector<HTMLElement>(".post-card-title")?.click();
		return;
	}
	const { save, label, trigger, panel: key } = button.dataset;
	if (save) {
		const rows = items("saved");
		const url = absolute(save);
		const exists = rows.some(row => row.url === url);
		store("saved", exists ? rows.filter(row => row.url !== url) : [{url, title: label || url}, ...rows]);
		refreshButtons();
	}
	if (key || trigger) {
		if (button.closest(".mobile-extras")) document.querySelector<HTMLElement>(".mobile-menu-close")?.click();
		if (key) showPanel(key);
		if (trigger) setTimeout(() => document.getElementById(trigger)?.click(), 50);
	}
	if (button.id === "tools-toggle") {
		const expanded = button.parentElement!.classList.toggle("expanded");
		button.setAttribute("aria-expanded", String(expanded));
		button.setAttribute("aria-label", expanded ? "收起阅读工具" : "展开阅读工具");
	}
});
window.addEventListener("storage", refreshButtons);
document.addEventListener("swup:page:view", initialize);
initialize();
