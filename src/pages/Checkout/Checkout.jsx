import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShoppingBag, CreditCard, CheckCircle2 } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { Alert, EmptyState, LoadingSpinner } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import {
  createOrder,
  initiatePayment,
  confirmPayment,
  failPayment,
  getAddresses,
  saveAddress,
  getPaymentConfig,
} from '../../services/orderService'
import { useForm } from '../../hooks/useForm'

function Checkout() {
  const { user } = useAuth()
  const {
    items,
    subtotal,
    clearCart,
    refreshFromApi,
    loading: cartLoading,
    ready: cartReady,
  } = useCart()
  const navigate = useNavigate()
  const [addresses, setAddresses] = useState([])
  const [loadingAddresses, setLoadingAddresses] = useState(true)
  const [paymentStatus, setPaymentStatus] = useState(null)
  const [completedOrder, setCompletedOrder] = useState(null)
  const [demoPayments, setDemoPayments] = useState(false)
  const submittingRef = useRef(false)

  const form = useForm({
    addressId: '',
    paymentMethod: 'cod',
    full_name: user?.name || '',
    phone: user?.phone || '',
    line1: '',
    city: '',
    state: '',
    pincode: '',
    country: 'India',
  })

  useEffect(() => {
    getPaymentConfig()
      .then((config) => setDemoPayments(Boolean(config?.demo)))
      .catch(() => setDemoPayments(false))
  }, [])

  useEffect(() => {
    if (!user) return
    ;(async () => {
      try {
        const data = await getAddresses()
        setAddresses(data || [])
        const defaultAddr = data?.find((a) => a.is_default) || data?.[0]
        if (defaultAddr) {
          form.setValues((prev) => ({ ...prev, addressId: defaultAddr.id }))
        }
      } catch {
        setAddresses([])
      } finally {
        setLoadingAddresses(false)
      }
    })()
  }, [user])

  // Wait for cart sync — never treat "still loading" as an empty cart
  if (!cartReady || cartLoading) {
    return (
      <PageWrapper title="Checkout">
        <LoadingSpinner className="min-h-[40vh]" label="Loading cart" />
      </PageWrapper>
    )
  }

  if (items.length === 0 && !completedOrder) {
    return (
      <PageWrapper title="Checkout">
        <EmptyState
          icon={ShoppingBag}
          title="Nothing to checkout"
          description="Add products to your cart before checking out."
          actionLabel="Go to shop"
          actionTo="/shop"
        />
      </PageWrapper>
    )
  }

  async function resolveShippingAddress() {
    if (form.values.addressId) {
      const existing = addresses.find((a) => a.id === form.values.addressId)
      if (existing) return existing
    }

    if (!form.values.line1 || !form.values.city || !form.values.pincode || !form.values.state) {
      throw new Error('Enter a delivery address or select a saved one.')
    }

    return saveAddress({
      full_name: form.values.full_name || user?.name || 'Customer',
      phone: form.values.phone || '0000000000',
      address_line1: form.values.line1,
      line1: form.values.line1,
      city: form.values.city,
      state: form.values.state,
      postal_code: form.values.pincode,
      pincode: form.values.pincode,
      country: form.values.country || 'India',
      is_default: true,
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submittingRef.current || form.loading) return
    submittingRef.current = true
    form.setError('')
    form.setLoading(true)
    setPaymentStatus(null)

    try {
      await refreshFromApi()

      const address = await resolveShippingAddress()
      const shippingAddress = {
        full_name: address.full_name || form.values.full_name,
        phone: address.phone || form.values.phone,
        line1: address.address_line1 || address.line1 || form.values.line1,
        address_line1: address.address_line1 || address.line1 || form.values.line1,
        city: address.city,
        state: address.state,
        pincode: address.postal_code || address.pincode || form.values.pincode,
        postal_code: address.postal_code || address.pincode || form.values.pincode,
        country: address.country || 'India',
      }

      const order = await createOrder({ shipping_address: shippingAddress })
      if (!order?.id) throw new Error('Order was not created')
      setCompletedOrder(order)

      const outcome = form.values.paymentMethod
      setPaymentStatus('processing')

      if (!demoPayments && outcome !== 'cod') {
        throw new Error('Only cash on delivery is available until a payment provider is connected.')
      }

      if (demoPayments && outcome === 'demo_cancel') {
        setPaymentStatus('cancelled')
        form.setError('Simulated payment cancelled. The order stays unpaid and the cart was not cleared.')
        return
      }

      const payment = await initiatePayment(order.id, outcome === 'cod' ? 'cod' : 'other')

      if (demoPayments && outcome === 'demo_fail') {
        if (payment?.id) await failPayment(payment.id)
        setPaymentStatus('failed')
        form.setError('Simulated payment failed. No money was charged and the cart was not cleared.')
        return
      }

      if (demoPayments && outcome !== 'cod') {
        if (!payment?.id) throw new Error('Payment initiation did not return a payment id')
        await confirmPayment(payment.id)
      }

      await clearCart()
      setPaymentStatus('success')
    } catch (error) {
      form.setError(error.message)
      setPaymentStatus('failed')
    } finally {
      form.setLoading(false)
      submittingRef.current = false
    }
  }

  if (paymentStatus === 'success' && completedOrder) {
    return (
      <PageWrapper title="Order confirmed" description="Your order is stored. Payment status depends on the method you chose." noindex>
        <Card className="mx-auto max-w-lg text-center">
          <CheckCircle2 className="mx-auto mb-4 h-16 w-16 text-success" />
          <h2 className="font-heading text-2xl">Thank you for your order!</h2>
          <p className="mt-2 text-text-secondary">
            Order{' '}
            <span className="font-mono font-medium">
              {completedOrder.order_number || completedOrder.id?.slice(0, 8)}
            </span>{' '}
            was created in the database.
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Payment:{' '}
            <span className="font-medium">
              {form.values.paymentMethod === 'cod'
                ? demoPayments
                  ? 'Simulated cash on delivery. No money was collected.'
                  : 'Cash on delivery. Payment is still pending.'
                : 'Simulated payment recorded as paid. No money was charged.'}
            </span>
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Total:{' '}
            <span className="font-medium">
              ₹{Number(completedOrder.total || 0).toLocaleString('en-IN')}
            </span>
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button to="/orders">View My Orders</Button>
            <Button to={`/orders/${completedOrder.id}`} variant="outline">
              Order details
            </Button>
          </div>
        </Card>
      </PageWrapper>
    )
  }

  const shipping = subtotal > 500 ? 0 : 40
  const total = subtotal + shipping

  return (
    <PageWrapper title="Checkout" description="Confirm the delivery address and place the order." noindex>
      <form className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]" onSubmit={handleSubmit}>
        <Card className="space-y-4">
          <Alert variant="error">{form.error}</Alert>
          <div className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm text-text-primary">
            {demoPayments
              ? 'Development payments are simulated. No real money is charged.'
              : 'Card and UPI are not connected. Cash on delivery places the order as unpaid.'}
          </div>

          <h2 className="font-heading text-2xl">Delivery address</h2>
          {loadingAddresses ? (
            <p className="text-sm text-text-secondary">Loading addresses…</p>
          ) : addresses.length > 0 ? (
            <div className="space-y-2">
              {addresses.map((address) => (
                <label
                  key={address.id}
                  className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-secondary/50 bg-background/60 px-3 py-3"
                >
                  <input
                    type="radio"
                    name="addressId"
                    checked={form.values.addressId === address.id}
                    onChange={() => form.setValues((prev) => ({ ...prev, addressId: address.id }))}
                    className="mt-1 accent-primary"
                  />
                  <span className="text-sm">
                    <span className="font-medium text-text-primary">
                      {address.full_name || address.label || 'Address'}
                    </span>
                    <br />
                    {address.address_line1 || address.line1}, {address.city}, {address.state}{' '}
                    {address.postal_code || address.pincode}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Full name"
                name="full_name"
                value={form.values.full_name}
                onChange={form.handleChange}
                required
              />
              <Input
                label="Phone"
                name="phone"
                value={form.values.phone}
                onChange={form.handleChange}
                required
              />
              <Input
                label="Address"
                name="line1"
                value={form.values.line1}
                onChange={form.handleChange}
                required
                containerClassName="sm:col-span-2"
              />
              <Input label="City" name="city" value={form.values.city} onChange={form.handleChange} required />
              <Input label="State" name="state" value={form.values.state} onChange={form.handleChange} required />
              <Input
                label="Pincode"
                name="pincode"
                value={form.values.pincode}
                onChange={form.handleChange}
                required
              />
              <Input
                label="Country"
                name="country"
                value={form.values.country}
                onChange={form.handleChange}
                required
              />
            </div>
          )}

          <h2 className="pt-2 font-heading text-2xl">Payment</h2>
          <div className="space-y-2">
            {(demoPayments
              ? [
                  ['demo_success', 'Simulated payment success'],
                  ['demo_fail', 'Simulated payment failed'],
                  ['demo_cancel', 'Simulated payment cancelled'],
                  ['cod', 'Cash on delivery'],
                ]
              : [['cod', 'Cash on delivery']]
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-secondary/50 px-3"
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value={value}
                  checked={form.values.paymentMethod === value}
                  onChange={form.handleChange}
                  className="accent-primary"
                />
                <span className="text-sm">{label}</span>
              </label>
            ))}
          </div>
        </Card>

        <Card className="h-fit space-y-4">
          <h2 className="font-heading text-2xl">Order summary</h2>
          <ul className="space-y-2 text-sm">
            {items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  {item.image ? (
                    <img src={item.image} alt="" className="h-8 w-8 rounded object-cover" />
                  ) : null}
                  <span className="truncate">
                    {item.name} × {item.quantity}
                  </span>
                </span>
                <span>₹{(item.price * item.quantity).toLocaleString('en-IN')}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-1 border-t border-secondary/40 pt-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between">
              <span>Shipping</span>
              <span>{shipping === 0 ? 'Free' : `₹${shipping}`}</span>
            </div>
            <div className="flex justify-between font-semibold text-primary">
              <span>Total (estimate)</span>
              <span>₹{total.toLocaleString('en-IN')}</span>
            </div>
            <p className="text-xs text-text-secondary">Final totals are calculated on the server.</p>
          </div>
          <Button type="submit" className="w-full" loading={form.loading} disabled={form.loading}>
            <CreditCard className="h-4 w-4" />
            Place order
          </Button>
          <Button type="button" variant="outline" className="w-full" onClick={() => navigate('/cart')}>
            Back to cart
          </Button>
        </Card>
      </form>
    </PageWrapper>
  )
}

export default Checkout
