<script setup lang="ts">
/**
 * Privacy (PG-05, ANALYTICS §5), with the switch that turns off visit counting. Describes what the site actually
 * does; Laurie approves the wording before launch (IMPLEMENTATION_PLAN §7).
 */
const title = 'Privacy | Laurie Hanson Books'
const description = 'What Laurie Hanson Books collects, why, who it is shared with, and how to turn off visit counting.'
useSeoMeta({ title, description, ogTitle: title, ogDescription: description })
</script>

<template>
  <ContentPage title="Privacy" lead="We collect only what we need to send your books, answer your messages and understand how the site is used. We never sell it.">
    <h2>When you order</h2>
    <p>
      We keep your name, email, phone number if you give one, the shipping address, the books you ordered and their
      dedications. We use them to sign and send your books, to email you about your order, and for our accounts.
      Payment is handled by PayPal: your card or bank details never reach us.
    </p>
    <p>
      Dedications often include a child's name. They are used only to sign the book. They are never added to our
      mailing list or used for marketing.
    </p>

    <h2>Our newsletter</h2>
    <p>
      If you sign up, or tick the box at checkout, your email address is kept by MailerLite, which sends our emails.
      You'll get an email to confirm first, and every email has a link to unsubscribe.
    </p>

    <h2>When you write to us</h2>
    <p>Messages from the contact form are kept so Laurie can reply, and are not used for anything else.</p>

    <h2>Visit counting</h2>
    <p>
      To see which pages help people find the right book, this site counts visits itself, without cookies and without
      advertising or tracking companies. Your browser keeps a random visit number and the name of the site or email
      that brought you, such as "newsletter". We don't record your IP address or anything that names you. If you buy,
      that visit number is saved with your order, so we can tell which links lead to sales.
    </p>
    <AnalyticsOptOut />

    <h2>Who else sees your details</h2>
    <ul>
      <li><strong>PayPal</strong> processes payments.</li>
      <li><strong>Resend</strong> sends order and contact emails.</li>
      <li><strong>MailerLite</strong> sends the newsletter, if you sign up.</li>
      <li><strong>Supabase</strong> and <strong>Netlify</strong> store the site's data and run the site.</li>
    </ul>
    <p>Each handles your details only to provide its service to us.</p>

    <h2>Your choices</h2>
    <p>
      To see, correct or delete what we hold about you, <NuxtLink to="/contact" :prefetch="false">send us a message</NuxtLink>.
      We keep order records as long as the law requires for accounts and taxes.
    </p>
  </ContentPage>
</template>
