<script setup lang="ts">
/** Add a private note to an order's history (BO-11): seen by staff only */
withDefaults(defineProps<{ busy?: boolean; error?: string }>(), { busy: false, error: '' })
const emit = defineEmits<{ add: [text: string] }>()
const text = ref('')
function submit() {
  if (!text.value.trim()) return
  emit('add', text.value.trim())
}
/** The page clears it once saved */
defineExpose({ clear: () => (text.value = '') })
</script>

<template>
  <form class="note" @submit.prevent="submit">
    <label for="note-text">Add a note <span class="muted">(staff only; the buyer never sees it)</span></label>
    <textarea id="note-text" v-model="text" rows="2" maxlength="2000" />
    <p v-if="error" class="alert" role="alert">{{ error }}</p>
    <p><button class="abtn quiet" type="submit" :disabled="busy || !text.trim()">{{ busy ? 'Saving…' : 'Add note' }}</button></p>
  </form>
</template>

<style scoped>
.note { display: flex; flex-direction: column; gap: 4px; max-width: 620px; margin-top: 14px; }
.note p { margin: 4px 0; }
</style>
