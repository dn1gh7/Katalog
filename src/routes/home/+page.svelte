<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageServerData } from './$types';
	import * as flyer from "$lib/assets/example.json"
	import {Star} from "@lucide/svelte"
	import Button from '$lib/components/form/Button.svelte';
	import TextInput from '$lib/components/form/TextInput.svelte';

	let { data }: { data: PageServerData } = $props();
	let questions = [
			{
				id: 1,
				text: `Where did you go to school?`
			},
			{
				id: 2,
				text: `What is your mother's name?`
			},
			{
				id: 3,
				text: `What is another personal fact that an attacker could easily find with Google?`
			}
		];

	let selected = $state();
	let answer = $state('');
</script>

<header>
    <div>
        <h1>Yurr, {data.user.name}!</h1>
        <p>Your user ID is {data.user.id}.</p>
    </div>
    <form method="post" action="?/signOut" use:enhance>
	<Button>Sign out</Button>
    </form>
</header>
<section>
    <form>
        <TextInput --label-color="black" label={"Suche"}/>
        <select
       	bind:value={selected}
       	onchange={() => (answer = '')}
        >
            <option value="" selected >{'Kategorie auswählen'}</option>
       	{#each questions as question}
      		<option value={question}>
     			{question.text}
      		</option>
       	{/each}
        </select>
        <select
       	bind:value={selected}
       	onchange={() => (answer = '')}
        >
            <option value="" selected >{'Herkunftsland filtern'}</option>
       	{#each questions as question}
      		<option value={question}>
     			{question.text}
      		</option>
       	{/each}
        </select>
    </form>
    <nav>
        <span>Katalog</span>
        <span>Favoriten</span>
        <span>Einkaufsliste</span>
    </nav>
</section>
<ul>
   	{#each flyer.products as product}
  		<li>
  		    {product.name} | {product.price} €
  		    <Star size={20} strokeWidth={1.2}/>
  		</li>
   	{/each}
</ul>

<style>
    header {
        grid-column-start: content-start;
        grid-column-end: content-end;
        grid-row-start: main-start;
        grid-row-end: header-start;

        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
    }

    section {
        grid-column-start: content-start;
        grid-column-end: content-end;
        grid-row-start: header-start;
        grid-row-end: content-start;
        display: flex;
        flex-direction: column;
        row-gap: 0.66rem;
    }


    nav {
        display: flex;
        justify-content: space-evenly;
        column-gap: 0.66rem;
    }

    nav span {
        flex: 1;
        text-align: center;
        padding: 0.33rem 0.66rem;
        background-color: lightgray;
    }

    ul {
        grid-column-start: content-start;
		grid-column-end: content-end;
		grid-row-start: content-start;
        display: flex;
        flex-direction: column;
        flex: 1;
        gap: 1.66rem;
        overflow-y: scroll;
        scrollbar-gutter: stable;
        padding: 0.9rem 0;
        padding-right: 0.66rem;
        gap: 0.5rem;
    }

    section form {
        display: flex;
        flex-direction: row;
        align-items: flex-end;
        gap: 0.66rem;
    }

    select {
        height: 1.66rem;
        width: 100%;
        border-radius: 0;
        border: 1px solid black;
        padding-left: 0.3rem;
        color: black;
		background-color: white;
    }

    select:focus {
        outline: 1px solid black;
    }

    li {
        padding: 0.3rem 0.6rem;
        display: flex;
        flex-direction: row;
        justify-content: space-between;
        align-items: center;
    }

    li:nth-child(odd) {
        background-color: #dcdcdc;
    }
</style>
