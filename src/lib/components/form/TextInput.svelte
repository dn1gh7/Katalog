<script lang="ts">
	let { label = '', ...props } = $props();
</script>

<label>
	<p>{label}</p>
	<input {...props} />
</label>

<style>
    label {
        width: 100%;
    }

	p {
		color: var(--label-color, #ffffff);
		padding-bottom: 0.25rem;
	}

	input {
	    width: 100%;
		border-radius: 0;
		border: 1px solid black;
		text-indent: 0.3rem;
		display: block;
		height: 1.66rem;
		accent-color: black;
	}

	input:focus {
        outline: 1px solid black;
	}
</style>
