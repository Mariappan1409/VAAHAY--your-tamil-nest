import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShoppingBag } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { Alert, EmptyState } from '../../components/common'
import { Button, Card, Input } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'
import { useCart } from '../../context/CartContext'
import { createOrder, getAddresses } from '../../services/orderService'
import { useForm } from '../../hooks/useForm'

function Checkout() {
  const { user } = useAuth()
  const { items, subtotal, clearCart } = useCart()
  const navigate = useNavigate()
  const [addresses, setAddresses] = useState([])
  const form = useForm({
    addressId: '',
    paymentMethod: 'card',
  })
  const { setValues } = form

  useEffect(() => {
    if (!user) return
    getAddresses(user.id).then((data) => {
      setAddresses(data)
      if (data[0]) {
        setValues((prev) => ({ ...prev, addressId: data[0].id }))
      }
    })
  }, [user, setValues])

  if (items.length === 0) {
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

  async function handleSubmit(event) {
    event.preventDefault()
    form.setError('')
    form.setLoading(true)

    try {
      if (!form.values.addressId && addresses.length > 0) {
        throw new Error('Please select a delivery address.')
      }
      if (addresses.length === 0) {
        throw new Error('Please add an address before checkout.')
      }

      const address = addresses.find((item) => item.id === form.values.addressId)
      const order = await createOrder(user.id, {
        items,
        subtotal,
        shipping: 8,
        total: subtotal + 8,
        paymentMethod: form.values.paymentMethod,
        address,
      })
      clearCart()
      navigate(`/orders/${order.id}`)
    } catch (error) {
      form.setError(error.message)
    } finally {
      form.setLoading(false)
    }
  }

  return (
    <PageWrapper
      title="Checkout"
      description="Confirm address and payment to place your mock order."
    >
      <form className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]" onSubmit={handleSubmit}>
        <Card className="space-y-4">
          <Alert variant="error">{form.error}</Alert>
          <h2 className="font-heading text-2xl">Delivery address</h2>
          {addresses.length === 0 ? (
            <div>
              <p className="text-sm text-text-secondary">
                No saved addresses yet.
              </p>
              <Button type="button" className="mt-3" to="/addresses" variant="outline">
                Manage addresses
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {addresses.map((address) => (
                <label
                  key={address.id}
                  className="flex cursor-pointer gap-3 rounded-lg border border-secondary/60 p-4"
                >
                  <input
                    type="radio"
                    name="addressId"
                    value={address.id}
                    checked={form.values.addressId === address.id}
                    onChange={form.handleChange}
                    className="mt-1 accent-primary"
                  />
                  <span className="text-sm text-text-secondary">
                    <span className="block font-medium text-text-primary">
                      {address.label}
                    </span>
                    {address.line1}, {address.city}, {address.state} {address.postalCode}
                  </span>
                </label>
              ))}
            </div>
          )}

          <h2 className="pt-4 font-heading text-2xl">Payment</h2>
          <select
            name="paymentMethod"
            value={form.values.paymentMethod}
            onChange={form.handleChange}
            className="w-full rounded-lg border border-secondary/70 bg-white px-4 py-2.5 text-sm"
          >
            <option value="card">Card (mock)</option>
            <option value="cod">Cash on delivery (mock)</option>
          </select>
          {form.values.paymentMethod === 'card' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Cardholder" name="cardName" placeholder="Name on card" />
              <Input label="Card number" name="cardNumber" placeholder="4242 4242 4242 4242" />
            </div>
          )}
        </Card>

        <Card className="h-fit space-y-3">
          <h2 className="font-heading text-2xl">Summary</h2>
          {items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span className="text-text-secondary">
                {item.name} × {item.quantity}
              </span>
              <span>${(item.price * item.quantity).toFixed(2)}</span>
            </div>
          ))}
          <div className="border-t border-secondary/40 pt-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>${subtotal.toFixed(2)}</span>
            </div>
            <div className="mt-2 flex justify-between">
              <span>Shipping</span>
              <span>$8.00</span>
            </div>
            <div className="mt-3 flex justify-between font-medium text-primary">
              <span>Total</span>
              <span>${(subtotal + 8).toFixed(2)}</span>
            </div>
          </div>
          <Button type="submit" className="w-full" size="lg" loading={form.loading}>
            Place order
          </Button>
        </Card>
      </form>
    </PageWrapper>
  )
}

export default Checkout
