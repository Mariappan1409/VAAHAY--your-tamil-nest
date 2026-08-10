import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { getStorage, setStorage } from '../utils/storage'
import { useAuth } from './AuthContext'

const CartContext = createContext(null)

export function CartProvider({ children }) {
  const { user } = useAuth()
  const storageKey = user ? `vaahay_cart_${user.id}` : 'vaahay_cart_guest'
  const [items, setItems] = useState(() => getStorage(storageKey, []))

  useEffect(() => {
    setItems(getStorage(storageKey, []))
  }, [storageKey])

  useEffect(() => {
    setStorage(storageKey, items)
  }, [items, storageKey])

  const value = useMemo(() => {
    const count = items.reduce((sum, item) => sum + item.quantity, 0)
    const subtotal = items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    )

    return {
      items,
      count,
      subtotal,
      addItem(product, quantity = 1) {
        setItems((prev) => {
          const existing = prev.find((item) => item.id === product.id)
          if (existing) {
            return prev.map((item) =>
              item.id === product.id
                ? { ...item, quantity: item.quantity + quantity }
                : item,
            )
          }
          return [
            ...prev,
            {
              id: product.id,
              name: product.name,
              price: product.price,
              quantity,
            },
          ]
        })
      },
      updateQuantity(productId, quantity) {
        setItems((prev) =>
          prev
            .map((item) =>
              item.id === productId
                ? { ...item, quantity: Math.max(1, quantity) }
                : item,
            )
            .filter((item) => item.quantity > 0),
        )
      },
      removeItem(productId) {
        setItems((prev) => prev.filter((item) => item.id !== productId))
      },
      clearCart() {
        setItems([])
      },
    }
  }, [items])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart must be used within CartProvider')
  }
  return context
}
