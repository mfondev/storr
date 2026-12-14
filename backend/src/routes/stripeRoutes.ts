import Stripe from 'stripe'
import { Router } from 'express'
import type { Request, Response } from 'express'

const secretKey = process.env.STRIPE_SECRET_KEY
if (!secretKey) {
  throw new Error('Missing STRIPE_SECRET_KEY in backend/.env')
}

const stripe = new Stripe(secretKey)
const router = Router()

// POST /stripe/subscribe — create a Checkout session for the chosen plan.
router.post('/subscribe', async (req: Request, res: Response) => {
  try {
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
      subscription_data: {
        trial_period_days: 7,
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

export default router