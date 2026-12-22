<script setup lang="ts">
import type { CheckoutDetails } from '#shared/checkout'
import { US_STATES } from '#shared/pricing'

/**
 * The buyer's details on one short form, phone first (CHK-02): contact, where to send the books (US only), and the
 * newsletter box, unchecked (CHK-13). Messages from the server's check appear beside their fields.
 */
defineProps<{
  /** Messages keyed by field, e.g. 'ship.postal' */
  errors: Record<string, string>
}>()
const details = defineModel<CheckoutDetails>({ required: true })
const id = useId()
const f = (name: string) => `${id}-${name.replace('.', '-')}`
</script>

<template>
  <div class="form">
    <fieldset>
      <legend>Your details</legend>
      <div class="field">
        <label :for="f('email')">Email</label>
        <input :id="f('email')" v-model="details.email" type="email" autocomplete="email" required :aria-invalid="errors.email ? 'true' : undefined" :aria-describedby="errors.email ? `${f('email')}-error` : `${f('email')}-hint`">
        <p v-if="errors.email" :id="`${f('email')}-error`" class="error">{{ errors.email }}</p>
        <p v-else :id="`${f('email')}-hint`" class="hint">For your receipt and order updates.</p>
      </div>
      <div class="field">
        <label :for="f('name')">Your name</label>
        <input :id="f('name')" v-model="details.name" type="text" autocomplete="name" required :aria-invalid="errors.name ? 'true' : undefined" :aria-describedby="errors.name ? `${f('name')}-error` : undefined">
        <p v-if="errors.name" :id="`${f('name')}-error`" class="error">{{ errors.name }}</p>
      </div>
      <div class="field">
        <label :for="f('phone')">Phone <span class="opt">(optional)</span></label>
        <input :id="f('phone')" v-model="details.phone" type="tel" autocomplete="tel" :aria-describedby="`${f('phone')}-hint`">
        <p :id="`${f('phone')}-hint`" class="hint">Only if we need to ask about your order.</p>
      </div>
    </fieldset>

    <fieldset>
      <legend>Send the books to</legend>
      <div class="field">
        <label :for="f('ship.name')">Name</label>
        <input :id="f('ship.name')" v-model="details.ship.name" type="text" autocomplete="shipping name" required :aria-invalid="errors['ship.name'] ? 'true' : undefined" :aria-describedby="errors['ship.name'] ? `${f('ship.name')}-error` : undefined">
        <p v-if="errors['ship.name']" :id="`${f('ship.name')}-error`" class="error">{{ errors['ship.name'] }}</p>
      </div>
      <div class="field">
        <label :for="f('ship.line1')">Street address</label>
        <input :id="f('ship.line1')" v-model="details.ship.line1" type="text" autocomplete="shipping address-line1" required :aria-invalid="errors['ship.line1'] ? 'true' : undefined" :aria-describedby="errors['ship.line1'] ? `${f('ship.line1')}-error` : undefined">
        <p v-if="errors['ship.line1']" :id="`${f('ship.line1')}-error`" class="error">{{ errors['ship.line1'] }}</p>
      </div>
      <div class="field">
        <label :for="f('ship.line2')">Apartment, suite, etc. <span class="opt">(optional)</span></label>
        <input :id="f('ship.line2')" v-model="details.ship.line2" type="text" autocomplete="shipping address-line2">
      </div>
      <div class="row">
        <div class="field city">
          <label :for="f('ship.city')">City</label>
          <input :id="f('ship.city')" v-model="details.ship.city" type="text" autocomplete="shipping address-level2" required :aria-invalid="errors['ship.city'] ? 'true' : undefined" :aria-describedby="errors['ship.city'] ? `${f('ship.city')}-error` : undefined">
          <p v-if="errors['ship.city']" :id="`${f('ship.city')}-error`" class="error">{{ errors['ship.city'] }}</p>
        </div>
        <div class="field">
          <label :for="f('ship.state')">State</label>
          <select :id="f('ship.state')" v-model="details.ship.state" autocomplete="shipping address-level1" required :aria-invalid="errors['ship.state'] ? 'true' : undefined" :aria-describedby="errors['ship.state'] ? `${f('ship.state')}-error` : undefined">
            <option value="" disabled>Choose</option>
            <option v-for="[code, name] in US_STATES" :key="code" :value="code">{{ name }}</option>
          </select>
          <p v-if="errors['ship.state']" :id="`${f('ship.state')}-error`" class="error">{{ errors['ship.state'] }}</p>
        </div>
        <div class="field zip">
          <label :for="f('ship.postal')">ZIP code</label>
          <input :id="f('ship.postal')" v-model="details.ship.postal" type="text" inputmode="numeric" autocomplete="shipping postal-code" required :aria-invalid="errors['ship.postal'] ? 'true' : undefined" :aria-describedby="errors['ship.postal'] ? `${f('ship.postal')}-error` : undefined">
          <p v-if="errors['ship.postal']" :id="`${f('ship.postal')}-error`" class="error">{{ errors['ship.postal'] }}</p>
        </div>
      </div>
      <p class="hint">We ship within the United States.</p>
    </fieldset>

    <label class="check">
      <input v-model="details.marketingOptIn" type="checkbox">
      <span>Email me news from Laurie, such as new books. <span class="opt">Unsubscribe any time.</span></span>
    </label>
  </div>
</template>

<style scoped>
fieldset { border: 0; margin: 0 0 22px; padding: 0; }
legend { font: 700 22px var(--serif); margin-bottom: 10px; padding: 0; }
.field { margin-bottom: 14px; }
label { display: block; font-weight: 700; margin-bottom: 4px; }
.opt { font-weight: 600; color: var(--soft); }
input[type='email'], input[type='text'], input[type='tel'], select {
  width: 100%; min-height: 48px; padding: 10px 14px; border: 2px solid var(--ink); border-radius: 12px;
  background: #fff; font: 17px var(--sans); color: var(--ink);
}
[aria-invalid='true'] { border-color: #a1261c !important; }
.row { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 0.8fr); gap: 12px; }
.error { margin: 4px 0 0; color: #a1261c; font-weight: 700; font-size: 15px; }
.hint { margin: 4px 0 0; font-size: 14px; color: var(--soft); }
.check { display: flex; gap: 10px; align-items: flex-start; font-weight: 600; cursor: pointer; }
.check input { width: 22px; height: 22px; margin-top: 2px; flex: none; accent-color: var(--amber); }
@media (max-width: 560px) {
  .row { grid-template-columns: 1fr 1fr; }
  .city { grid-column: 1 / -1; }
}
</style>
