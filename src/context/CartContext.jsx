import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getStorage, setStorage, removeStorage } from '../utils/storage'
import { useAuth } from './AuthContext'
import * as cartService from '../services/cartService'

const CartContext = createContext(null)
const GUEST_KEY = 'vaahay_cart_guest'

function toCartItem(product, quantity = 1) {
  return {
    id: product.id,
    cartItemId: product.cartItemId,
    name: product.name,
    price: Number(product.price) || 0,
    quantity: Math.max(1, Number(quantity) || 1),
    image: product.image_url || product.image || product.images?.[0]?.image_url || null,
    vendor: product.vendor?.store_name || product.vendor || product.seller || null,
    stock: product.stock,
  }
}

export function CartProvider({ children }) {
  const { user, isAuthenticated, loading: authLoading } = useAuth()
  const [items, setItems] = useState(() => getStorage(GUEST_KEY, []))
  const [loading, setLoading] = useState(false)
  const [ready, setReady] = useState(false)

  const refreshFromApi = useCallback(async () => {
    if (!isAuthenticated) return []
    setLoading(true)
    try {
      const cart = await cartService.getCart()
      const next = cart.items || []
      setItems(next)
      return next
    } catch (err) {
      console.warn('[cart] Failed to load server cart:', err.message)
      return null
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated])

  // On login: merge guest cart into server cart, then load server cart
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      // Wait until auth finished loading so we don't treat "loading" as guest
      if (authLoading) return

      setReady(false)

      if (!isAuthenticated) {
        setItems(getStorage(GUEST_KEY, []))
        if (!cancelled) setReady(true)
        return
      }

      const guestItems = getStorage(GUEST_KEY, [])
      if (guestItems.length > 0) {
        for (const item of guestItems) {
          if (!item?.id) continue
          try {
            await cartService.addToCart(item.id, item.quantity || 1)
          } catch (err) {
            console.warn('[cart] Skipping guest item during merge:', err.message)
          }
        }
        removeStorage(GUEST_KEY)
      }

      if (!cancelled) {
        await refreshFromApi()
        setReady(true)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [isAuthenticated, user?.id, refreshFromApi, authLoading])

  const cartMode = useRef(isAuthenticated ? 'user' : 'guest')

  useEffect(() => {
    const previous = cartMode.current
    const next = isAuthenticated ? 'user' : 'guest'
    cartMode.current = next

    if (authLoading) return

    if (next === 'guest' && previous === 'user') {
      setItems(getStorage(GUEST_KEY, []))
      return
    }

    if (next === 'guest') {
      setStorage(GUEST_KEY, items)
    }
  }, [items, isAuthenticated, authLoading])

  const value = useMemo(() => {
    const count = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
    const subtotal = items.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
      0,
    )

    return {
      items,
      count,
      subtotal,
      loading,
      ready,
      refreshFromApi,
      async addItem(product, quantity = 1) {
        if (!product?.id) {
          throw new Error('Invalid product')
        }
        const qty = Math.max(1, Number(quantity) || 1)
        const stock = Number(product.stock)
        const existing = items.find((item) => item.id === product.id)
        const currentQty = Number(existing?.quantity) || 0
        const nextQty = currentQty + qty
        if (Number.isFinite(stock) && stock >= 0 && nextQty > stock) {
          throw new Error(
            stock <= 0
              ? 'Out of stock'
              : currentQty >= stock
                ? 'Maximum available quantity reached.'
                : `Only ${stock} units available`,
          )
        }

        // Optimistic UI update so navbar counter moves immediately
        setItems((prev) => {
          const row = prev.find((item) => item.id === product.id)
          if (row) {
            return prev.map((item) =>
              item.id === product.id
                ? { ...item, quantity: (Number(item.quantity) || 0) + qty, stock: stock || item.stock }
                : item,
            )
          }
          return [...prev, toCartItem({ ...product, stock }, qty)]
        })

        if (isAuthenticated) {
          try {
            await cartService.addToCart(product.id, qty)
            await refreshFromApi()
          } catch (err) {
            await refreshFromApi()
            throw err
          }
        }
      },
      async updateQuantity(productId, quantity) {
        const nextQty = Math.max(0, Number(quantity) || 0)
        const item = items.find((i) => i.id === productId)
        const stock = Number(item?.stock)
        if (nextQty > 0 && Number.isFinite(stock) && stock >= 0 && nextQty > stock) {
          throw new Error('Maximum available quantity reached.')
        }

        setItems((prev) =>
          prev
            .map((row) => (row.id === productId ? { ...row, quantity: Math.max(1, nextQty) } : row))
            .filter((row) => (nextQty > 0 ? true : row.id !== productId)),
        )

        if (isAuthenticated && item?.cartItemId) {
          try {
            if (nextQty <= 0) {
              await cartService.removeFromCart(item.cartItemId)
            } else {
              await cartService.updateCartItem(item.cartItemId, nextQty)
            }
            await refreshFromApi()
          } catch (err) {
            await refreshFromApi()
            throw err
          }
        } else if (!isAuthenticated && nextQty <= 0) {
          setItems((prev) => prev.filter((row) => row.id !== productId))
        }
      },
      async removeItem(productId) {
        const item = items.find((i) => i.id === productId)
        setItems((prev) => prev.filter((row) => row.id !== productId))

        if (isAuthenticated && item?.cartItemId) {
          try {
            await cartService.removeFromCart(item.cartItemId)
            await refreshFromApi()
          } catch (err) {
            await refreshFromApi()
            throw err
          }
        }
      },
      async clearCart() {
        setItems([])
        if (!isAuthenticated) {
          removeStorage(GUEST_KEY)
          return
        }
        try {
          await cartService.clearCart()
        } catch {
          /* ignore */
        }
        await refreshFromApi()
      },
    }
  }, [items, loading, ready, isAuthenticated, refreshFromApi])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart must be used within CartProvider')
  }
  return context
}
