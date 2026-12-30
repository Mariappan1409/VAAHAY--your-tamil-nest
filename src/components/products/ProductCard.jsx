import { memo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, Heart, Minus, Plus, ShoppingBag, Star, Store, Truck } from 'lucide-react'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import Card from '../ui/Card'
import { useCart } from '../../context/CartContext'
import { useWishlist } from '../../context/WishlistContext'
import { getCategoryName } from '../../services/productService'
import { cn } from '../../utils/cn'

function ProductCard({ product, className = '', compact = false, categories = [] }) {
 const navigate = useNavigate()
 const { addItem, updateQuantity, items } = useCart()
 const { isWishlisted, toggleItem } = useWishlist()
 const wishlisted = isWishlisted(product.id)
 const sellerName = product.seller || product.vendor?.store_name || 'VAAHAY Seller'
 const inStock = product.inStock ?? (Number(product.stock) > 0)
 const price = Number(product.price) || 0
 const compare = Number(product.compare_price || product.compare_at_price || product.originalPrice) || 0
 const discount =
   product.discount ||
   (compare > price && compare > 0 ? Math.round(((compare - price) / compare) * 100) : 0)
 const rating = Number(product.average_rating ?? product.rating ?? 0)
 const reviews = Number(product.review_count ?? product.reviews ?? 0)
 const stock = Number(product.stock ?? 0)
 const cartItem = items.find((i) => i.id === product.id)
 const quantity = Number(cartItem?.quantity) || 0
 const atMaxStock = stock > 0 && quantity >= stock
 const categoryLabel =
   product.categoryName ||
   getCategoryName(product.category_id || product.category, categories)

 function handleBuyNow() {
 if (!inStock) return
 ;(async () => {
   try {
     if (quantity <= 0) {
       await addItem({ ...product, price, inStock, stock })
     }
     navigate('/checkout')
   } catch (err) {
     window.alert(err.message || 'Could not add to cart')
   }
 })()
 }

 async function handleAdd() {
   try {
     await addItem({ ...product, price, inStock, stock })
   } catch (err) {
     window.alert(err.message || 'Could not add to cart')
   }
 }

 async function handleIncrement() {
   if (atMaxStock) {
     window.alert('Maximum available quantity reached.')
     return
   }
   try {
     await updateQuantity(product.id, quantity + 1)
   } catch (err) {
     window.alert(err.message || 'Could not update quantity')
   }
 }

 async function handleDecrement() {
   try {
     await updateQuantity(product.id, quantity - 1)
   } catch (err) {
     window.alert(err.message || 'Could not update quantity')
   }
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
 'relative overflow-hidden rounded-none rounded-t-lg bg-[#EDE8DF] transition-transform duration-300 group-hover:scale-[1.02]',
 compact ? 'h-44' : 'h-48 sm:h-52',
 )}
 >
 {(product.image_url || product.image || product.images?.[0]?.image_url) ? (
 <img
 src={product.image_url || product.image || product.images?.[0]?.image_url}
 alt={product.name}
 width={480}
 height={360}
 className="h-full w-full object-cover"
 loading="lazy"
 decoding="async"
 />
 ) : (
 <div className="placeholder-media flex h-full w-full items-center justify-center rounded-none">
 <span className="text-sm">Product</span>
 </div>
 )}
 </div>
 </Link>

 {discount ? (
 <Badge variant="accent" className="absolute left-2.5 top-2.5">
 -{discount}%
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
 to={`/shop?q=${encodeURIComponent(sellerName)}`}
 className="inline-flex items-center gap-1 text-xs text-text-secondary transition hover:text-primary"
 >
 <Store className="h-3.5 w-3.5 shrink-0" />
 <span className="truncate">Sold by {sellerName}</span>
 {product.vendorRating ? (
 <span className="ml-0.5 inline-flex items-center gap-0.5 text-accent">
 <Star className="h-3 w-3 fill-accent" />
 {product.vendorRating}
 </span>
 ) : null}
 </Link>

 <div>
 <p className="text-[11px] uppercase tracking-[0.12em] text-text-secondary">
 {categoryLabel}
 </p>
 <Link to={`/shop/${product.id}`}>
 <h3 className="mt-0.5 line-clamp-2 font-heading text-lg leading-snug text-text-primary transition-colors hover:text-primary sm:text-xl">
 {product.name}
 </h3>
 </Link>
 </div>

 <div className="flex items-baseline gap-2">
 <p className="text-base font-semibold text-primary sm:text-lg">
 ₹{price.toLocaleString('en-IN')}
 </p>
 {compare > price ? (
 <p className="text-sm text-text-secondary line-through">
 ₹{compare.toLocaleString('en-IN')}
 </p>
 ) : null}
 </div>

 <div className="flex items-center gap-1 text-xs text-text-secondary sm:text-sm">
 <Star className="h-3.5 w-3.5 fill-accent text-accent" />
 <span>
 {rating}
 <span className="text-text-secondary/80"> ({reviews})</span>
 </span>
 </div>

 {product.delivery ? (
 <p className="inline-flex items-center gap-1 text-xs text-primary">
 <Truck className="h-3.5 w-3.5" />
 {product.delivery}
 </p>
 ) : null}

 <div className="mt-auto grid grid-cols-2 gap-2 pt-1">
 {quantity >= 1 ? (
   <div className="inline-flex min-h-11 items-center justify-between gap-1 rounded-lg border border-secondary/50 bg-white px-1">
     <button
       type="button"
       aria-label="Decrease quantity"
       className="inline-flex h-9 w-9 items-center justify-center rounded-md text-text-primary hover:bg-secondary/40"
       onClick={handleDecrement}
     >
       <Minus className="h-4 w-4" />
     </button>
     <span className="min-w-6 text-center text-sm font-semibold tabular-nums">{quantity}</span>
     <button
       type="button"
       aria-label="Increase quantity"
       className="inline-flex h-9 w-9 items-center justify-center rounded-md text-text-primary hover:bg-secondary/40 disabled:cursor-not-allowed disabled:opacity-40"
       disabled={atMaxStock}
       onClick={handleIncrement}
       title={atMaxStock ? 'Maximum available quantity reached.' : 'Increase quantity'}
     >
       <Plus className="h-4 w-4" />
     </button>
   </div>
 ) : (
   <Button
     size="sm"
     variant="secondary"
     className="min-h-11 px-2 text-xs sm:text-sm"
     disabled={!inStock}
     onClick={handleAdd}
   >
     <ShoppingBag className="h-4 w-4" />
     {inStock ? 'Add to Cart' : 'Sold out'}
   </Button>
 )}
 <Button
 size="sm"
 className="min-h-11 px-2 text-xs sm:text-sm"
 disabled={!inStock}
 onClick={handleBuyNow}
 >
 Buy Now
 </Button>
 </div>
 </div>
 </Card>
 )
}

export default memo(ProductCard)
