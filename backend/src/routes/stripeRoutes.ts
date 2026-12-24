import Stripe from 'stripe'
import { Router } from 'express'
import type { Request, Response } from 'express'

import { prisma } from '../config/db.ts'
import { protect } from '../middleware/authMiddleware.ts'
import type { Plan } from '../../generated/prisma/enums.ts'

const secretKey = process.env.STRIPE_SECRET_KEY
if (!secretKey) {
  throw new Error('Missing STRIPE_SECRET_KEY in backend/.env')
}

const stripe = new Stripe(secretKey)
const router = Router()

// A subscription in its free trial counts as Pro, as does one that is paid up.
const PRO_STATUSES: ReadonlySet<string> = new Set(['active', 'trialing'])

const planFor = (status: string): Plan => (PRO_STATUSES.has(status) ? 'PRO' : 'FREE')

// Stripe fields can be an id or the expanded object; we only ever need the id.
const idOf = (value: string | { id: string } | null): string | null =>
  typeof value === 'string' ? value : (value?.id ?? null)

// POST /stripe/subscribe — create a Checkout session for the signed-in user.
router.post('/subscribe', protect, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' })
    }
    const user = await prisma.user.findUnique({ where: { id: req.user.id } })
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }
    if (user.plan === 'PRO') {
      return res.status(409).json({ error: 'You already have storr Pro' })
    }

    const { plan } = req.body as { plan: 'monthly' | 'yearly' }

    const priceId = plan === 'yearly'
      ? process.env.STRIPE_PRICE_YEARLY
      : process.env.STRIPE_PRICE_MONTHLY

    if (!priceId) {
      return res.status(500).json({ error: 'Subscription price is not configured' })
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      // Payment methods come from the Stripe Dashboard config (card, Apple/Google Pay, …).
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      // Ties the payment back to this account when the webhook arrives. Reuse
      // the Stripe customer if they've subscribed before, so history stays together.
      client_reference_id: user.id,
      ...(user.stripeCustomerId
        ? { customer: user.stripeCustomerId }
        : { customer_email: user.email }),
      subscription_data: {
        trial_period_days: 7,
        metadata: { userId: user.id },
      },
      success_url: 'https://yourapp.com/success?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://yourapp.com/cancel',
    })

    res.json({ url: session.url })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Something went wrong'
    res.status(500).json({ error: message })
  }
})

/**
 * POST /stripe/webhook — Stripe tells us when a subscription starts, changes
 * or ends, and we set the user's plan to match. Mounted in server.ts with a raw
 * body parser *before* express.json, because the signature check needs the
 * exact bytes Stripe sent.
 */
export const stripeWebhook = async (req: Request, res: Response) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  if (!webhookSecret) {
    return res.status(500).json({ error: 'Stripe webhook is not configured' })
  }

  const signature = req.headers['stripe-signature']
  if (typeof signature !== 'string' || !Buffer.isBuffer(req.body)) {
    return res.status(400).json({ error: 'Missing Stripe signature' })
  }

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret)
  } catch {
    // Not from Stripe (or the secret is wrong) — never act on it.
    return res.status(400).json({ error: 'Invalid Stripe signature' })
  }

  try {
    switch (event.type) {
      // Checkout finished: link the Stripe customer + subscription to the user.
      case 'checkout.session.completed': {
        const session = event.data.object
        const userId = session.client_reference_id
        const subscriptionId = idOf(session.subscription)
        if (!userId || !subscriptionId) break
        const subscription = await stripe.subscriptions.retrieve(subscriptionId)
        await prisma.user.update({
          where: { id: userId },
          data: {
            plan: planFor(subscription.status),
            stripeCustomerId: idOf(session.customer),
            stripeSubscriptionId: subscriptionId,
          },
        })
        break
      }
      // Trial ended, payment failed, renewed, cancelled… follow the status.
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object
        const plan: Plan =
          event.type === 'customer.subscription.deleted' ? 'FREE' : planFor(subscription.status)
        const userId = subscription.metadata.userId
        const customerId = idOf(subscription.customer)
        await prisma.user.updateMany({
          where: userId ? { id: userId } : { stripeCustomerId: customerId ?? '' },
          data: { plan, stripeSubscriptionId: subscription.id },
        })
        break
      }
      default:
        // Other events aren't used; acknowledge them so Stripe doesn't retry.
        break
    }
    res.json({ received: true })
  } catch (error) {
    // A 500 makes Stripe retry later, which is what we want if the DB blipped.
    console.error('Stripe webhook failed for event', event.id, error instanceof Error ? error.message : error)
    res.status(500).json({ error: 'Webhook handler failed' })
  }
}

export default router
