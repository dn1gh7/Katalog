<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData } from './$types';
	import TextInput from '$lib/components/form/TextInput.svelte';

	let { form }: { form: ActionData } = $props();
</script>

<div class="container">
	<div>
		<h1>Login</h1>
		<form method="post" action="?/signInEmail" use:enhance>
			<TextInput label="Email" name="email" />
			<TextInput } type="password" label="Passwort" name="password" />
			<button>Login</button>
		</form>
		<p style="color: red">{form?.message ?? ''}</p>
	</div>
</div>

<style>
	.container {
	    grid-column-start: content-start;
		grid-column-end: content-end;
		grid-row-start: content-start;
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: center;
		justify-content: center;
	}

	.container div {
		width: 350px;
		background-color: black;
		padding: 1.66rem;
	}

	h1 {
		color: white;
		margin-bottom: 1rem;
	}

	form {
		display: flex;
		flex-direction: column;
		row-gap: 0.5rem;
	}

	button {
		margin-top: 0.5rem;
		width: 100%;
		height: 1.66rem;
		border-radius: 0;
		border: none;
	}
</style>
