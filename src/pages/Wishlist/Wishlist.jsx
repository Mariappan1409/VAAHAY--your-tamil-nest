import { PageWrapper } from '../../components/layout'
import { EmptyState } from '../../components/common'
import ProductCard from '../../components/products/ProductCard'
import { useWishlist } from '../../context/WishlistContext'
import { products } from '../../data/products'
import { Heart } from 'lucide-react'

function Wishlist() {
  const { items } = useWishlist()
  const wishlistedProducts = products.filter((product) =>
    items.some((item) => item.id === product.id),
  )

  return (
    <PageWrapper
      title="Wishlist"
      description="Save products you love and add them to your cart anytime."
    >
      {wishlistedProducts.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No saved items"
          description="Tap the heart on any product to build your wishlist."
          actionLabel="Browse shop"
          actionTo="/shop"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {wishlistedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </PageWrapper>
  )
}

export default Wishlist
