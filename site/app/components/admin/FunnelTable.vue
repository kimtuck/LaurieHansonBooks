<script setup lang="ts">
import { formatCents } from '#shared/catalog'
import { FUNNEL_STEPS, TOO_FEW_VISITS, rate, type Report } from '#shared/reports'

/**
 * The sales funnel (RPT-04; ANALYTICS §2, §7): visits reaching each step, with counts beside the percentages, and
 * rates on fewer than 100 visits marked as too few to judge.
 */
const props = defineProps<{ report: Report }>()
const few = computed(() => props.report.visits < TOO_FEW_VISITS)
const pct = (part: number, whole: number) => {
  const r = rate(part, whole)
  return r === null ? '–' : `${r}%`
}
</script>

<template>
  <div>
    <table>
      <caption class="sr">Sales funnel</caption>
      <thead>
        <tr><th scope="col">Step</th><th scope="col">Visits</th><th scope="col">From previous step</th><th scope="col">From all visits</th></tr>
      </thead>
      <tbody>
        <tr v-for="(step, i) in FUNNEL_STEPS" :key="step">
          <th scope="row">{{ step }}</th>
          <td class="n">{{ report.funnel[i] }}</td>
          <td class="n">{{ i === 0 ? '' : pct(report.funnel[i]!, report.funnel[i - 1]!) }}</td>
          <td class="n">
            {{ pct(report.funnel[i]!, report.funnel[0]!) }}
            <span class="bar" :style="{ width: `${rate(report.funnel[i]!, report.funnel[0]!) ?? 0}%` }" aria-hidden="true" />
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="few" class="warn">Fewer than {{ TOO_FEW_VISITS }} visits: these rates are too few to judge. Compare months, not days.</p>
    <p class="muted small">
      Abandoned checkouts: <strong>{{ report.abandoned.count }}</strong> visits began checkout and hadn't paid 24 hours later<template v-if="report.abandoned.withOrder">;
      {{ report.abandoned.withOrder }} of them filled in their details, for books worth {{ formatCents(report.abandoned.valueCents) }}</template>.
    </p>
    <p v-if="report.sales.withoutVisit" class="muted small">
      {{ report.sales.withoutVisit }} paid {{ report.sales.withoutVisit === 1 ? 'order has' : 'orders have' }} no recorded visit (analytics turned off, or blocked): counted in sales, not in these rates.
    </p>
  </div>
</template>

<style scoped>
table { max-width: 720px; }
.n { font-variant-numeric: tabular-nums; position: relative; }
tbody th { font-weight: 600; color: var(--ink); font-size: 16px; border-bottom: 1px solid var(--paper2); }
.bar { display: block; height: 6px; margin-top: 4px; background: var(--amber); border-radius: 3px; max-width: 100%; }
.small { font-size: 15px; max-width: 720px; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
