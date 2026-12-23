<script setup lang="ts">
/** Search and filters above the order list (BO-10). Sends them when the form is submitted, not on every key */
export interface OrderFilterValues {
  q: string
  book: string
  from: string
  to: string
  dedication: boolean
}
const props = defineProps<{ modelValue: OrderFilterValues; books: { slug: string; title: string }[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: OrderFilterValues] }>()

const draft = reactive({ ...props.modelValue })
watch(() => props.modelValue, (v) => Object.assign(draft, v))
const apply = () => emit('update:modelValue', { ...draft })
function clear() {
  Object.assign(draft, { q: '', book: '', from: '', to: '', dedication: false })
  apply()
}
const any = computed(() => Boolean(props.modelValue.q || props.modelValue.book || props.modelValue.from || props.modelValue.to || props.modelValue.dedication))
</script>

<template>
  <form class="filters" role="search" @submit.prevent="apply">
    <p class="grow">
      <label for="of-q">Search</label>
      <input id="of-q" v-model="draft.q" type="search" placeholder="Order number, name or email">
    </p>
    <p>
      <label for="of-book">Book</label>
      <select id="of-book" v-model="draft.book">
        <option value="">All books</option>
        <option v-for="b in books" :key="b.slug" :value="b.slug">{{ b.title }}</option>
      </select>
    </p>
    <p>
      <label for="of-from">Ordered from</label>
      <input id="of-from" v-model="draft.from" type="date">
    </p>
    <p>
      <label for="of-to">to</label>
      <input id="of-to" v-model="draft.to" type="date">
    </p>
    <p class="check">
      <input id="of-ded" v-model="draft.dedication" type="checkbox">
      <label for="of-ded">With a dedication</label>
    </p>
    <p class="buttons">
      <button class="abtn" type="submit">Search</button>
      <button v-if="any" class="adm-link" type="button" @click="clear">Clear</button>
    </p>
  </form>
</template>

<style scoped>
.filters { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: flex-end; margin: 0 0 14px; }
.filters p { margin: 0; display: flex; flex-direction: column; gap: 3px; }
.grow { flex: 1 1 240px; }
.check { flex-direction: row !important; align-items: center; gap: 6px !important; padding-bottom: 10px; }
.buttons { flex-direction: row !important; align-items: center; gap: 14px !important; }
</style>
