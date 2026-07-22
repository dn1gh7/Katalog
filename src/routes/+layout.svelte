<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<main class="app">
	{@render children()}
</main>

<style>
	.app {
		height: 100vh;
		width: 100vw;
		display: grid;
		grid-template-columns: [main-start] 1fr [content-start] 1fr [content-end] 1fr [main-end];
		grid-template-rows: [main-start] 100px [header-start] 100px [content-start] 1fr [content-end] 100px [main-end];
	}
</style>
