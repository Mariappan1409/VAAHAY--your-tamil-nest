import { Minus, Plus, Trash2, ShoppingBag } from 'lucide-react'
import { PageWrapper } from '../../components/layout'
import { EmptyState } from '../../components/common'
import { Button, Card } from '../../components/ui'
import { useCart } from '../../context/CartContext'
import { useAuth } from '../../context/AuthContext'

function Cart() {
  const { items, subtotal, count, updateQuantity, removeItem } = useCart()
  const { isAuthenticated } = useAuth()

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

  const shipping = subtotal > 500 ? 0 : 40
  const total = subtotal + shipping

  return (
    <PageWrapper title="Cart" description={`${count} item${count === 1 ? '' : 's'} ready for checkout.`}>
      <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="space-y-4">
          {items.map((item) => (
            <Card key={item.id} className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.name}
                    className="h-16 w-16 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-secondary/40">
                    <ShoppingBag className="h-5 w-5 text-text-secondary" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="truncate font-heading text-xl text-text-primary">{item.name}</h2>
                  {item.vendor ? (
                    <p className="mt-0.5 text-xs text-text-secondary">Sold by {item.vendor}</p>
                  ) : null}
                  <p className="mt-1 text-sm text-primary">
                    ₹{Number(item.price || 0).toLocaleString('en-IN')}
                  </p>
                  {item.stock != null ? (
                    <p className="text-xs text-text-secondary">
                      {item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}
                    </p>
                  ) : null}
                </div>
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
                  className="rounded-lg border border-secondary/70 p-2 disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={async () => {
                    try {
                      await updateQuantity(item.id, item.quantity + 1)
                    } catch (err) {
                      window.alert(err.message || 'Maximum available quantity reached.')
                    }
                  }}
                  aria-label="Increase quantity"
                  disabled={item.stock != null && item.quantity >= item.stock}
                  title={
                    item.stock != null && item.quantity >= item.stock
                      ? 'Maximum available quantity reached.'
                      : 'Increase quantity'
                  }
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
            <span className="font-medium text-text-primary">
              ₹{subtotal.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-sm">
            <span className="text-text-secondary">Shipping</span>
            <span className="font-medium text-text-primary">
              {shipping === 0 ? 'Free' : `₹${shipping}`}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-secondary/40 pt-3 text-sm font-semibold text-primary">
            <span>Total</span>
            <span>₹{total.toLocaleString('en-IN')}</span>
          </div>
          {!isAuthenticated ? (
            <Button to="/login" state={{ from: '/checkout' }} className="mt-6 w-full" size="lg">
              Login to checkout
            </Button>
          ) : (
            <Button to="/checkout" className="mt-6 w-full" size="lg">
              Proceed to checkout
            </Button>
          )}
        </Card>
      </div>
    </PageWrapper>
  )
}

export default Cart
