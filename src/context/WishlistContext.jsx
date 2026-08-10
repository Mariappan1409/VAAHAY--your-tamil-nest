import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { getStorage, setStorage } from '../utils/storage'
import { useAuth } from './AuthContext'

const WishlistContext = createContext(null)

export function WishlistProvider({ children }) {
  const { user } = useAuth()
  const storageKey = user ? `vaahay_wishlist_${user.id}` : 'vaahay_wishlist_guest'
  const [items, setItems] = useState(() => getStorage(storageKey, []))

  useEffect(() => {
    setItems(getStorage(storageKey, []))
  }, [storageKey])

  useEffect(() => {
    setStorage(storageKey, items)
  }, [items, storageKey])

  const value = useMemo(
    () => ({
      items,
      count: items.length,
      isWishlisted(productId) {
        return items.some((item) => item.id === productId)
      },
      toggleItem(product) {
        setItems((prev) => {
          const exists = prev.some((item) => item.id === product.id)
          if (exists) {
            return prev.filter((item) => item.id !== product.id)
          }
          return [
            ...prev,
            {
              id: product.id,
              name: product.name,
              price: product.price,
              category: product.category,
              tag: product.tag,
            },
          ]
        })
      },
      removeItem(productId) {
        setItems((prev) => prev.filter((item) => item.id !== productId))
      },
    }),
    [items],
  )

  return (
    <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
  )
}

export function useWishlist() {
  const context = useContext(WishlistContext)
  if (!context) {
    throw new Error('useWishlist must be used within WishlistProvider')
  }
  return context
}
