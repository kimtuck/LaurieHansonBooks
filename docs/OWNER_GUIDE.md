# Running the shop: a short guide for Laurie

| | |
|---|---|
| **For** | Laurie, and anyone helping with orders |
| **Date** | 2026-12-24 |
| **Related** | [Runbook](RUNBOOK.md) (for the developer), [launch steps](STAGE_5_SETUP.md) |

This guide covers what you do day to day. You don't need to know how the site is built.

## Signing in

Go to **lauriehansonbooks.com/admin** and sign in with your email and password. Keep the password in your password manager. If you forget it, ask the developer for a new one: it takes a minute.

Signing in also tells the site "this is us", so your own visits aren't counted as customers in the reports.

## When someone orders

1. **You get an email** called "New order" with the books and any dedications. The customer gets their own confirmation, with a link to see their order.
2. Open the back office. The **Dashboard** shows what's waiting:
   - **Copies to sign**: books to sign and dedicate now.
   - **Parcels ready to mail**: signed and packed, waiting to go.
   - **Orders need attention**: something to look at (see below).
   - **Pre-ordered copies waiting**: for books not out yet. They wait until the release date, then move to the signing list.
3. **Signing sheet**: lists each copy with its dedication in large print. Print it, sign the books, then tick what you've signed and press the **Mark … signed** button. Those orders move to **Ready to mail**.
4. **Orders → Ready to mail**: press **Print all ready to mail** to print a page for every parcel waiting, oldest order first, with the books, the dedications and the address (no prices). Or tick just some orders and press **Packing slips**. **Addresses (spreadsheet)** gives the same addresses for labels.
5. After mailing, tick the orders, press **Mark shipped**, choose the carrier and type the tracking number. The customer is emailed automatically, with a tracking link.

Every change is recorded with your name in the order's **History**, so you can always see what happened.

## Things you can fix on an order

Open any order from **Orders** (search by name, email or order number such as LH-1042).
- **Change a dedication** or the **shipping address** if the customer asks. Changes are refused once everything has shipped.
- **Add a note** for yourself: customers never see notes.

## Refunds

Refunds are made **in PayPal**, not in the back office. In PayPal, open the payment under **Activity** and press **Issue refund**. Within a minute the order shows **Refunded** (or **Partly refunded**) and the customer is emailed.

## Needs attention

The dashboard card **Orders need attention** means a payment didn't match its order, or PayPal has held it for a week. You also get an email. Don't ship it. Check the payment in PayPal, and ask the developer if it isn't clear.

## Prices and shipping (the owner only)

**Prices** lets you change a book's price, the pre-order price and the shipping charge. A change shows on the site straight away. If you try something unusual, such as free or more than double, it asks "are you sure?" first.

## Messages from the website

The contact form and the libraries and schools form send an email to the shop's address. Reply to it as usual: your reply goes to the person who wrote.

## Reports

**Reports** shows visitors, the steps people take to buy (the "funnel"), people who started but didn't finish, the most visited pages, clicks to Amazon and library catalogs, and sales. Pick a period at the top. With few visitors the numbers move around a lot, so don't read too much into a single week.

## Orders on paper

Sales at fairs, or by cash or check, aren't in the system yet. Keep a list and the developer will add them later.

## If something looks wrong

| What you see | What to do |
|---|---|
| A customer says they paid and got no email | Open the order by their email. If it's there and **Paid**, tell them to check spam and send them the link on their order. If it isn't there, check PayPal's **Activity** for the payment and tell the developer |
| A customer's email address was wrong | You can't change the email on an order. Tell the developer |
| An order is in **Needs attention** | See above |
| The site doesn't load, or checkout fails | Tell the developer right away, with the time and what you saw |
| You can't sign in | Try again slowly. If it still fails, ask the developer for a new password |

**Developer:** _(name, phone and email to be filled in before launch)_
