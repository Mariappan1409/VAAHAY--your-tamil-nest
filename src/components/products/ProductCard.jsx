import { Link, useNavigate } from 'react-router-dom'
import { Eye, Heart, ShoppingBag, Star, Store, Truck } from 'lucide-react'
import { Badge, Button, Card } from '../ui'
import { useCart } from '../../context/CartContext'
import { useWishlist } from '../../context/WishlistContext'
import { getCategoryName } from '../../services/productService'
import { cn } from '../../utils/cn'

function ProductCard({ product, className = '', compact = false }) {
  const navigate = useNavigate()
  const { addItem } = useCart()
  const { isWishlisted, toggleItem } = useWishlist()
  const wishlisted = isWishlisted(product.id)

  function handleBuyNow() {
    if (!product.inStock) return
    addItem(product)
    navigate('/checkout')
  }

  return (
    <Card
      className={cn(
        'group flex h-full flex-col overflow-hidden p-0 transition-all duration-200 hover:-translate-y-1 hover:shadow-card',
        compact ? 'w-[220px] sm:w-[240px]' : '',
        className,
      )}
      padding={false}
      hover={false}
    >
      {/* Image */}
      <div className="relative">
        <Link to={`/shop/${product.id}`} className="block">
          <div
            className={cn(
              'placeholder-media rounded-none rounded-t-lg transition-transform duration-300 group-hover:scale-[1.02]',
              compact ? 'h-44' : 'h-48 sm:h-52',
            )}
          >
            <span className="text-sm">Product</span>
          </div>
        </Link>

        {product.discount ? (
          <Badge variant="accent" className="absolute left-2.5 top-2.5">
            -{product.discount}%
          </Badge>
        ) : product.tag ? (
          <Badge variant="secondary" className="absolute left-2.5 top-2.5">
            {product.tag}
          </Badge>
        ) : null}

        <button
          type="button"
          aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          onClick={() => toggleItem(product)}
          className="absolute right-2.5 top-2.5 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-white/95 text-text-primary shadow-soft transition hover:scale-105 hover:text-accent"
        >
          <Heart
            className={cn('h-4 w-4', wishlisted && 'fill-accent text-accent')}
          />
        </button>

        <Link
          to={`/shop/${product.id}`}
          className="absolute bottom-2.5 left-1/2 z-10 flex min-h-10 -translate-x-1/2 items-center gap-1.5 rounded-lg bg-white/95 px-3 text-xs font-medium text-primary opacity-100 shadow-soft transition sm:opacity-0 sm:group-hover:opacity-100"
        >
          <Eye className="h-3.5 w-3.5" />
          Quick view
        </Link>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col gap-2.5 p-3.5 sm:p-4">
        <Link
          to={`/shop?q=${encodeURIComponent(product.seller)}`}
          className="inline-flex items-center gap-1 text-xs text-text-secondary transition hover:text-primary"
        >
          <Store className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Sold by {product.seller}</span>
          {product.vendorRating ? (
            <span className="ml-0.5 inline-flex items-center gap-0.5 text-accent">
              <Star className="h-3 w-3 fill-accent" />
              {product.vendorRating}
            </span>
          ) : null}
        </Link>

        <div>
          <p className="text-[11px] uppercase tracking-[0.12em] text-text-secondary">
            {getCategoryName(product.category)}
          </p>
          <Link to={`/shop/${product.id}`}>
            <h3 className="mt-0.5 line-clamp-2 font-heading text-lg leading-snug text-text-primary transition-colors hover:text-primary sm:text-xl">
              {product.name}
            </h3>
          </Link>
        </div>

        <div className="flex items-baseline gap-2">
          <p className="text-base font-semibold text-primary sm:text-lg">
            ${product.price}
          </p>
          {product.originalPrice ? (
            <p className="text-sm text-text-secondary line-through">
              ${product.originalPrice}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-1 text-xs text-text-secondary sm:text-sm">
          <Star className="h-3.5 w-3.5 fill-accent text-accent" />
          <span>
            {product.rating}
            <span className="text-text-secondary/80"> ({product.reviews})</span>
          </span>
        </div>

        {product.delivery ? (
          <p className="inline-flex items-center gap-1 text-xs text-primary">
            <Truck className="h-3.5 w-3.5" />
            {product.delivery}
          </p>
        ) : null}

        <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
          <Button
            size="sm"
            variant="secondary"
            className="min-h-11 px-2 text-xs sm:text-sm"
            disabled={!product.inStock}
            onClick={() => addItem(product)}
          >
            <ShoppingBag className="h-4 w-4" />
            {product.inStock ? 'Add' : 'Sold out'}
          </Button>
          <Button
            size="sm"
            className="min-h-11 px-2 text-xs sm:text-sm"
            disabled={!product.inStock}
            onClick={handleBuyNow}
          >
            Buy Now
          </Button>
        </div>
      </div>
    </Card>
  )
}

export default ProductCard
