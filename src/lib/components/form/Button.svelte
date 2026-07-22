<script>
    let {children} = $props()
</script>

<button>{@render children()}</button>

<style>
	button {
		width: 100%;
		border-radius: 0;
		border: none;
		padding: 0.66rem 1.33rem
	}
</style>
