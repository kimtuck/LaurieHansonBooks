<script setup lang="ts">
/**
 * The dedication for one copy (CHK-03, CHK-04): optional, signature only when blank, with a character count, a few
 * examples, and a preview in Laurie's style of hand. What's typed is shown as text, never as HTML (SEC-06).
 */
const props = defineProps<{
  /** e.g. "Copy 2 of Treasure's Gift" */
  label: string
  maxLength: number
}>()
const model = defineModel<string>({ required: true })
const id = useId()
const left = computed(() => props.maxLength - model.value.length)
const tooLong = computed(() => left.value < 0)

const examples = [
  'For Emma, may you always have a friend like Treasure!',
  'Happy 6th birthday, Leo! Love, Grandma and Grandpa',
  'To the Lincoln Elementary readers, keep reading!',
]
</script>

<template>
  <div class="dedication">
    <label :for="id" class="label">{{ label }}: your message <span class="opt">(optional)</span></label>
    <textarea
      :id="id"
      v-model="model"
      rows="2"
      :maxlength="maxLength + 50"
      placeholder="Leave blank for Laurie's signature only"
      :aria-describedby="`${id}-help ${id}-count`"
      :aria-invalid="tooLong ? 'true' : undefined"
    />
    <div class="meta">
      <p :id="`${id}-help`" class="help">Laurie writes this by hand above her signature. Leave it blank for her signature only.</p>
      <p :id="`${id}-count`" class="count" :class="{ over: tooLong }" aria-live="polite">
        {{ tooLong ? `${-left} characters too long` : `${left} characters left` }}
      </p>
    </div>
    <div v-if="model.trim()" class="preview" aria-label="Preview">
      <p>{{ model.trim() }}</p>
      <span>— Laurie Hanson</span>
    </div>
    <details class="examples">
      <summary>Ideas for a message</summary>
      <ul>
        <li v-for="e in examples" :key="e">
          <button type="button" @click="model = e">{{ e }}</button>
        </li>
      </ul>
    </details>
  </div>
</template>

<style scoped>
.label { display: block; font-weight: 700; margin-bottom: 6px; }
.opt { font-weight: 600; color: var(--soft); }
textarea {
  width: 100%; padding: 10px 14px; border: 2px solid var(--ink); border-radius: 12px; background: #fff;
  font: 17px/1.4 var(--sans); color: var(--ink); resize: vertical;
}
textarea[aria-invalid='true'] { border-color: #a1261c; }
.meta { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.help, .count { margin: 4px 0 0; font-size: 14px; color: var(--soft); }
.count.over { color: #a1261c; font-weight: 700; }
.preview { margin-top: 10px; padding: 14px 18px; background: #fffdf8; border: 1px dashed var(--wood); border-radius: 12px; font: 500 24px/1.25 var(--hand); }
.preview p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.preview span { display: block; text-align: right; color: var(--amber); }
.examples { margin-top: 6px; font-size: 15px; }
.examples summary { cursor: pointer; color: var(--amber); font-weight: 700; padding: 6px 0; }
.examples ul { list-style: none; margin: 4px 0 0; padding: 0; }
.examples button { background: none; border: 0; padding: 6px 0; font: inherit; color: var(--ink); text-align: left; cursor: pointer; text-decoration: underline dotted; }
</style>
