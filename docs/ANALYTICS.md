# Analytics: Measuring the Sales Funnel

| | |
|---|---|
| **Status** | Approach approved by the owner 2026-12-20 |
| **Date** | 2026-12-20 |
| **Related** | [PRD](PRD.md) (SEO-12, RPT-04, RPT-07 to RPT-09, MKT-10), [implementation plan](IMPLEMENTATION_PLAN.md), [technical design](TECHNICAL_DESIGN.md) |

## 1. What this should tell us

1. How many visits turn into paid orders?
2. At which step do we lose people?
3. Which books, editions and sources of traffic lead to sales?
4. Did a change to the site, a price or a promotion help?

## 2. The funnel

| Step | A visit reaches it when | Recorded by |
|---|---|---|
| **1. Visit** | Any public page opens | Browser |
| **2. Book view** | A book page opens | Browser |
| **3. Add to cart** | A book or e-book is added to the cart | Browser |
| **4. Begin checkout** | The checkout page opens with something in the cart | Server |
| **5. Start payment** | The buyer submits their details and a PayPal order is created | Server |
| **6. Paid** | PayPal confirms the payment | **Order records** |

Steps 4 to 6 are recorded on our server, so ad blockers can't hide them. Step 5 isn't in the PRD's original list. It separates "put off by the shipping cost or the form" from "payment failed or was abandoned", which need different fixes.

**Counting rules**

- The funnel counts **visits**, not clicks. Adding three books in one visit counts once at step 3.
- A visit that reaches a step also counts for every earlier step, so skipping one, such as adding to the cart from the books list, doesn't distort the numbers.
- A visit belongs to the day it started.
- A visit ends after 30 minutes without activity. Someone who returns the next day is a new visit.

### Where people leave, and what to look at

| Biggest drop | Likely causes to check |
|---|---|
| Visit → Book view | Front page unclear, wrong audience arriving, slow pages |
| Book view → Add to cart | Price, description, unclear age fit, or buyers choosing Amazon (see §3) |
| Add to cart → Begin checkout | Shipping cost surprise, cart problems |
| Begin checkout → Start payment | Form too long, errors, total higher than expected |
| Start payment → Paid | Payment failures, missing payment option, trust |

## 3. What else is measured

| Measure | Definition | Why |
|---|---|---|
| **Conversion rate** | Visits with a paid order ÷ all visits | Overall success |
| **Step rate** | Visits reaching a step ÷ visits reaching the one before | Finds the weak step |
| **Checkout completion** | Visits with a paid order ÷ visits that began checkout | Health of the checkout |
| **Abandoned checkouts** | Visits that began checkout and had no paid order 24 hours later, with the order's value where one was created | Size of the missed opportunity |
| **Revenue** | Book and e-book sales after discounts and refunds, without shipping or tax | Sales |
| **Average order value; items per order** | Revenue ÷ paid orders; items ÷ paid orders | Effect of cross-selling |
| **Funnel by book and edition** | Steps 2 to 6 for one book. From step 3, also split into print, e-book and pre-order | Compares the books |
| **Funnel by source** | Every step, grouped by where the visit came from (§6) | Shows which promotion sells, beyond clicks |
| **Funnel by device** | Phone, tablet or computer | Catches phone problems |
| **Amazon and library clicks** | Visits that click through to another seller | Sales we can't see. Clicks, not purchases |
| **Email signups** | Forms sent, by page and book, beside the confirmed total from MailerLite | Audience for *Cara Nose It All* |
| **Payment failures** | Count and reason | Alerts to a broken checkout |
| **Top pages; searches that find us** | Page views; clicks from Google Search Console | Visibility |

Sales from events, cash and Amazon (BO-14, BO-46) count in sales reports but never in the web funnel.

## 4. How it works

**Decision: build a small event log of our own**, stored in the same database as the orders, with the reports in the back office.

| Option | For | Against |
|---|---|---|
| **Our own event log** (chosen) | Connects visits to real orders, so it can say which source led to revenue. Reports sit in the back office as RPT-04 requires. No monthly fee or outside company | We build and maintain the collection and the reports |
| **Plausible or Fathom** | Little to build; good general visitor reports | Monthly fee; must be pulled into the back office; can't be joined to individual orders |
| **Google Analytics** | Free; powerful | Heavier privacy duties, harder to use, more often blocked |

At this site's traffic the log stays small and simple. If it becomes a burden, Plausible can take over general visitor counts while steps 4 to 6 stay ours.

**Flow**

1. The first page opened creates a random visit ID, kept in the browser's local storage and replaced after 30 minutes without activity.
2. The browser sends each page's events together, in one request, to our own address, `/api/events`. A failure here never slows or breaks the page.
3. The server refuses requests from other sites, checks each event against the allowed list, drops bots, and saves it. See the [technical design](TECHNICAL_DESIGN.md) §7.
4. At checkout, the visit ID and source are saved with the order. PayPal's confirmation, received by the server, marks the order paid.
5. Reports read the event log for steps 1 to 5 and the order records for step 6.

### Events

| Event | Extra details saved |
|---|---|
| `page_view` | Page |
| `book_view` | Book |
| `add_to_cart`, `remove_from_cart` | Book, edition, whether it's a pre-order, quantity |
| `begin_checkout` | Items, book total |
| `payment_started` | Items, book total, shipping |
| `payment_failed` | Reason category |
| `outbound_click` | Book, edition, destination (Amazon or library catalog) |
| `signup` | Page, book |

Each event also has an ID, time, visit ID, page, device type, source (§6) and a test flag. There is no `paid` event, because order records are the only authority on payment.

**Adding an event** means adding it here first, with the question it answers. If no one would act on the answer, don't collect it.

## 5. Privacy

- **Never collected as analytics:** names, emails, addresses, dedications, IP addresses, or anything typed into a form. Only the website name of a referring page is kept, not its full address.
- No analytics cookies, advertising trackers or following people across sites. PayPal sets its own cookies, so its code loads only at checkout.
- The visit ID isn't linked to a person unless they buy; then it is stored with the order. The privacy policy must say so, and offer a way to turn analytics off.
- Individual events are kept for 25 months, enough to compare one holiday season with the last, and then reduced to daily totals.
- The privacy wording needs the review listed in the PRD (CMP-07).

## 6. Knowing where visits come from

Any link we control should carry tags, in lowercase:

| Where | Link ending |
|---|---|
| Newsletter | `?utm_source=newsletter&utm_medium=email&utm_campaign=cara-preorder` |
| Facebook post | `?utm_source=facebook&utm_medium=social&utm_campaign=cara-preorder` |
| QR code at a fair | `?utm_source=event&utm_medium=qr&utm_campaign=2027-spring-fair` |

Without tags, the source is the referring website, such as Google, or "direct" when there is none.

The browser reads the tags and then removes them from the address bar, so a shared link doesn't carry them on, and tagged links still use the cached page.

**Returning buyers:** many people look on one day and buy on another. The browser remembers only the *label* of the first source for 30 days, and sends it with the order. Reports can then show both the first source and the one for the buying visit. This isn't possible when someone changes device or clears their browser.

## 7. Reports in the back office

1. **Dashboard summary:** visits, paid orders, revenue and conversion for the last 30 days, against the 30 before.
2. **Sales funnel:** all six steps, with the count, step rate and overall rate. Filters: dates, book, edition, source, device.
3. **Sources:** visits, orders and revenue for each source and campaign.
4. **Books:** views, cart adds, sales and Amazon clicks for each book and edition.
5. **Abandoned checkouts:** date, items, value and the last step reached.
6. **Visits and pages:** trend over time, and top pages.

An example of the funnel report, **with made-up numbers**:

| Step | Visits | From previous step | From all visits |
|---|---|---|---|
| Visit | 400 | | 100% |
| Book view | 220 | 55% | 55% |
| Add to cart | 40 | 18% | 10% |
| Begin checkout | 28 | 70% | 7% |
| Start payment | 20 | 71% | 5% |
| Paid | 16 | 80% | 4% |

Here the first thing to examine would be the book pages, where most interested visitors leave.

### Reading small numbers

Traffic starts near zero, so percentages will jump around. Three orders from 100 visits is 3%, but the true rate could plausibly be anywhere from about 1% to 8%.

- Counts always appear beside percentages.
- A rate based on fewer than 100 visits is marked "too few to judge".
- Compare months, not days. At this traffic, judge changes before and after rather than running A/B tests.

## 8. Accuracy

- **Orders are exact; visits are estimates.** Ad blockers hide some visits and some bots get through. Reports say so.
- **Orders with no recorded visit** are shown on their own line. They count in sales but not in conversion rates, which would otherwise look too high.
- **Left out of reports:** signed-in staff, devices marked as ours, test orders (BO-45), preview sites and known bots.
- **Automated tests** walk through a purchase and check that each step is recorded exactly once.
- **Daily check:** a scheduled test visit confirms that events are being saved, and alerts the maintainer if not.
- **Monthly check:** paid orders are compared with PayPal's records (BO-20).

## 9. Build order

| When | What |
|---|---|
| **Stage 1**, foundation | Event log, `/api/events`, visit ID, sources (including the first-source label), page views |
| **Stage 2**, book pages | Book views, Amazon and library clicks, signups, opt-out |
| **Stage 3**, checkout | Steps 3 to 6, payment failures, visit ID saved with the order |
| **Stage 4 and launch** | Funnel report with the number of abandoned checkouts, dashboard summary, top pages, Amazon and library clicks, exclusions, tests, daily check, privacy wording, Search Console |
| **After launch** | Detailed reports for sources, books and individual abandoned checkouts; campaign results |
| **Later, if useful** | Search Console figures inside the back office; email campaign revenue (MKT-09) |

Collection must be working **on launch day**. Visits that aren't recorded can't be recovered later.

## 10. Using it

Once a month, look at the funnel and write down three things: the weakest step, one change to try, and the date it went live. The next month, check whether that step improved.

**Targets:** set none at launch. After about three months or 1,000 visits, whichever comes later, use the actual figures as the baseline.

## 11. Decisions

**Count visits, not people** (owner, 2026-12-20).

| | Counting visits (chosen) | Tracking people |
|---|---|---|
| **How** | A random ID that expires after 30 minutes without activity | A lasting ID for each browser, or a login |
| **Can tell us** | Where each visit drops out, which sources bring buyers, whether changes help | Also: how many visits before buying, how often people return, and the effect of earlier visits |
| **Can't tell us** | Whether two visits were the same person | Still misses people who change device or clear their browser |
| **Effect on numbers** | Conversion looks lower, since someone who visits twice and buys once counts as two visits | Closer to the share of *people* who buy |
| **Privacy** | Little to explain | More disclosure, and a consent popup is more likely |

Most of the gap is covered anyway. The first-source label (§6) shows what first brought a buyer in, and orders show repeat customers by email address.

**No cookie popup.** The site sells only in the U.S., where a popup generally isn't required for this kind of measurement. Confirm this in the privacy review (CMP-07). Avoiding cookies isn't what makes the difference: European rules treat a browser-stored ID much like a cookie. **Adding advertising trackers such as the Meta Pixel, or selling to Europe, would reopen the question.**

**Still open:** who besides the owner should see these reports?
