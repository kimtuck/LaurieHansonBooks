<script setup lang="ts">
/** Correct one copy's dedication (BO-17) before it is signed and shipped; the old wording stays in the history */
const props = withDefaults(defineProps<{ itemId: string; dedication: string; maxLength?: number; busy?: boolean; error?: string }>(), {
  maxLength: 150,
  busy: false,
  error: '',
})
const emit = defineEmits<{ save: [value: { itemId: string; dedication: string }]; cancel: [] }>()
const text = ref(props.dedication)
const id = computed(() => `ded-${props.itemId}`)
</script>

<template>
  <form class="ded" @submit.prevent="emit('save', { itemId, dedication: text.trim() })">
    <label :for="id">Dedication <span class="muted">(leave empty for a signature only)</span></label>
    <textarea :id="id" v-model="text" rows="3" :maxlength="maxLength" />
    <span class="muted small">{{ text.length }} / {{ maxLength }}</span>
    <p v-if="error" class="alert" role="alert">{{ error }}</p>
    <p class="actions">
      <button class="abtn" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Save dedication' }}</button>
      <button class="abtn quiet" type="button" @click="emit('cancel')">Cancel</button>
    </p>
  </form>
</template>

<style scoped>
.ded { display: flex; flex-direction: column; gap: 4px; max-width: 560px; }
textarea { font-family: var(--hand) !important; font-size: 22px !important; }
.small { font-size: 14px; align-self: flex-end; }
.actions { display: flex; gap: 12px; margin: 6px 0 0; }
</style>
