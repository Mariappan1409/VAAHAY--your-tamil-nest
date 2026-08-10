import { Minus, Plus, Trash2 } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { EmptyState } from '../../components/common'
import { Button, Card } from '../../components/ui'
import { useCart } from '../../context/CartContext'

function Cart() {
  const { items, subtotal, updateQuantity, removeItem } = useCart()

  if (items.length === 0) {
    return (
      <PageWrapper title="Cart" description="Your selected items will appear here.">
        <EmptyState
          title="Your cart is empty"
          description="Browse the shop and add products to continue."
          actionLabel="Go to shop"
          actionTo="/shop"
        />
      </PageWrapper>
    )
  }

  return (
    <PageWrapper title="Cart" description="Review items before checkout.">
      <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-4">
          {items.map((item) => (
            <Card key={item.id} className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-heading text-xl text-text-primary">{item.name}</h2>
                <p className="mt-1 text-sm text-primary">${item.price}</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="rounded-lg border border-secondary/70 p-2"
                  onClick={() => updateQuantity(item.id, item.quantity - 1)}
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-6 text-center text-sm">{item.quantity}</span>
                <button
                  type="button"
                  className="rounded-lg border border-secondary/70 p-2"
                  onClick={() => updateQuantity(item.id, item.quantity + 1)}
                  aria-label="Increase quantity"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="rounded-lg p-2 text-error"
                  onClick={() => removeItem(item.id)}
                  aria-label="Remove item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>

        <Card className="h-fit">
          <h2 className="font-heading text-2xl">Order summary</h2>
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-text-secondary">Subtotal</span>
            <span className="font-medium text-text-primary">${subtotal.toFixed(2)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-sm">
            <span className="text-text-secondary">Shipping</span>
            <span className="font-medium text-text-primary">Calculated at checkout</span>
          </div>
          <Button to="/checkout" className="mt-6 w-full" size="lg">
            Proceed to checkout
          </Button>
        </Card>
      </div>
    </PageWrapper>
  )
}

export default Cart
