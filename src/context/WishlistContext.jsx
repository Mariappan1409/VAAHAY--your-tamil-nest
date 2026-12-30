import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getStorage, setStorage } from '../utils/storage'
import { useAuth } from './AuthContext'
import * as wishlistService from '../services/wishlistService'

const WishlistContext = createContext(null)

function toWishlistProduct(product) {
  return {
    id: product.id,
    name: product.name,
    price: Number(product.price) || 0,
    compare_price: product.compare_price ?? product.originalPrice ?? null,
    stock: product.stock,
    inStock: product.inStock ?? (product.stock !== undefined ? Number(product.stock) > 0 : true),
    image_url: product.image_url || product.image || product.images?.[0]?.image_url || null,
    category_id: product.category_id || null,
    category: product.category || null,
    categoryName: product.categoryName || null,
    vendor: product.vendor || null,
    seller: product.seller || product.vendor?.store_name || null,
    tag: product.tag || null,
  }
}

export function WishlistProvider({ children }) {
  const { user, isAuthenticated, loading: authLoading } = useAuth()
  const storageKey = user ? `vaahay_wishlist_${user.id}` : 'vaahay_wishlist_guest'
  const [items, setItems] = useState(() => getStorage(storageKey, []))
  const wishlistKey = useRef(storageKey)

  useEffect(() => {
    if (authLoading) return
    const previous = wishlistKey.current
    wishlistKey.current = storageKey

    if (!isAuthenticated) {
      if (previous !== storageKey) {
        setItems(getStorage(storageKey, []))
      }
      return
    }

    let cancelled = false
    wishlistService
      .getWishlist()
      .then((rows) => {
        if (cancelled) return
        const serverItems = (rows || [])
          .map((row) => (row.products ? toWishlistProduct(row.products) : null))
          .filter(Boolean)
        setItems(serverItems)
        setStorage(storageKey, serverItems)
      })
      .catch(() => {
        if (!cancelled && previous !== storageKey) {
          setItems(getStorage(storageKey, []))
        }
      })

    return () => {
      cancelled = true
    }
  }, [storageKey, isAuthenticated, authLoading])

  useEffect(() => {
    if (authLoading) return
    setStorage(storageKey, items)
  }, [items, storageKey, authLoading])

  const value = useMemo(
    () => ({
      items,
      count: items.length,
      isWishlisted(productId) {
        return items.some((item) => item.id === productId)
      },
      toggleItem(product) {
        if (!product?.id) return
        const exists = items.some((item) => item.id === product.id)
        setItems((prev) => {
          const already = prev.some((item) => item.id === product.id)
          if (already) return prev.filter((item) => item.id !== product.id)
          return [...prev, toWishlistProduct(product)]
        })

        if (isAuthenticated) {
          if (exists) {
            wishlistService.removeFromWishlist(product.id).catch(() => {})
          } else {
            wishlistService.addToWishlist(product.id).catch(() => {})
          }
        }
      },
      removeItem(productId) {
        setItems((prev) => prev.filter((item) => item.id !== productId))
        if (isAuthenticated) {
          wishlistService.removeFromWishlist(productId).catch(() => {})
        }
      },
    }),
    [items, isAuthenticated],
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
