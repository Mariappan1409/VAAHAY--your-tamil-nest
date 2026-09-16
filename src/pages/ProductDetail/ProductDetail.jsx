import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Heart, Star } from 'lucide-react'
import { Container, PageWrapper } from '../../components/layout'
import { Alert, LoadingSpinner } from '../../components/common'
import { Badge, Button, Card } from '../../components/ui'
import Textarea from '../../components/ui/Textarea'
import { useCart } from '../../context/CartContext'
import { useWishlist } from '../../context/WishlistContext'
import { useAuth } from '../../context/AuthContext'
import {
  getCategoryName,
  getProductById,
  getProductReviews,
  submitProductReview,
} from '../../services/productService'
import { useForm } from '../../hooks/useForm'

function ProductDetail() {
  const { id } = useParams()
  const { addItem } = useCart()
  const { isWishlisted, toggleItem } = useWishlist()
  const { isAuthenticated, isCustomer } = useAuth()
  const [product, setProduct] = useState(null)
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeImage, setActiveImage] = useState(null)
  const reviewForm = useForm({ rating: '5', comment: '' })

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([getProductById(id), getProductReviews(id)])
      .then(([productData, reviewData]) => {
        if (!active) return
        setProduct(productData)
        setReviews(Array.isArray(reviewData) ? reviewData : [])
        const images = productData?.images || []
        const primary =
          productData?.image_url ||
          images.find((i) => i.is_primary)?.image_url ||
          images[0]?.image_url ||
          null
        setActiveImage(primary)
        setLoading(false)
      })
      .catch(() => {
        if (!active) return
        setProduct(null)
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  if (loading) {
    return (
      <PageWrapper>
        <LoadingSpinner label="Loading product" />
      </PageWrapper>
    )
  }

  if (!product) {
    return (
      <PageWrapper title="Product not found" narrow>
        <Button to="/shop">Back to shop</Button>
      </PageWrapper>
    )
  }

  const gallery = (product.images || [])
    .map((img) => (typeof img === 'string' ? img : img.image_url))
    .filter(Boolean)
  const mainImage = activeImage || product.image_url || gallery[0] || null
  const sellerName = product.vendor?.store_name || product.seller || 'VAAHAY Seller'
  const price = Number(product.price) || 0
  const compare = Number(product.compare_price || product.originalPrice) || 0
  const inStock = product.inStock ?? Number(product.stock) > 0
  const rating = product.average_rating || product.rating || 0
  const reviewCount = product.review_count ?? product.reviews ?? reviews.length

  async function handleReviewSubmit(event) {
    event.preventDefault()
    reviewForm.setError('')
    reviewForm.setSuccess('')

    if (!isAuthenticated) {
      reviewForm.setError('Please login to write a review.')
      return
    }
    if (!isCustomer) {
      reviewForm.setError('Only customers can submit product reviews.')
      return
    }
    if (!String(reviewForm.values.comment || '').trim()) {
      reviewForm.setError('Please write a review comment.')
      return
    }

    reviewForm.setLoading(true)
    try {
      const result = await submitProductReview({
        productId: product.id,
        rating: Number(reviewForm.values.rating),
        comment: reviewForm.values.comment,
      })
      reviewForm.setSuccess(
        result.message || 'Review submitted and pending approval.',
      )
      reviewForm.setValues({ rating: '5', comment: '' })
    } catch (err) {
      reviewForm.setError(err.message || 'Failed to submit review')
    } finally {
      reviewForm.setLoading(false)
    }
  }

  return (
    <section className="section-spacing">
      <Container>
        <div className="mb-6 text-sm text-text-secondary">
          <Link to="/shop" className="hover:text-primary">
            Shop
          </Link>
          <span className="mx-2">/</span>
          <span>{product.name}</span>
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <div className="overflow-hidden rounded-lg bg-[#EDE8DF] shadow-soft">
              {mainImage ? (
                <img
                  src={mainImage}
                  alt={product.name}
                  className="min-h-[360px] w-full object-cover"
                />
              ) : (
                <div className="placeholder-media flex min-h-[360px] items-center justify-center">
                  <span>No image available</span>
                </div>
              )}
            </div>
            {gallery.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {gallery.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setActiveImage(url)}
                    className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${
                      activeImage === url ? 'border-primary' : 'border-transparent'
                    }`}
                  >
                    <img src={url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <Badge variant="secondary">
              {getCategoryName(product.category_id || product.category)}
            </Badge>
            <h1 className="mt-3 font-heading text-4xl text-text-primary">{product.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-text-secondary">
              <span className="inline-flex items-center gap-1">
                <Star className="h-4 w-4 fill-accent text-accent" />
                {rating} · {reviewCount} reviews
              </span>
            </div>

            <Card className="mt-4 flex items-center justify-between gap-3 p-4" hover={false}>
              <div>
                <p className="text-xs uppercase tracking-[0.14em] text-text-secondary">Sold by</p>
                <Link
                  to={`/shop?q=${encodeURIComponent(sellerName)}`}
                  className="mt-1 block font-heading text-xl text-primary hover:underline"
                >
                  {sellerName}
                </Link>
              </div>
              <Button
                to={`/shop?q=${encodeURIComponent(sellerName)}`}
                variant="outline"
                size="sm"
                className="min-h-11 shrink-0"
              >
                Visit store
              </Button>
            </Card>

            <div className="mt-4 flex items-baseline gap-3">
              <p className="text-2xl font-medium text-primary">
                ₹{price.toLocaleString('en-IN')}
              </p>
              {compare > price ? (
                <p className="text-base text-text-secondary line-through">
                  ₹{compare.toLocaleString('en-IN')}
                </p>
              ) : null}
            </div>
            <p className="mt-4 text-sm leading-relaxed text-text-secondary">
              {product.description}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                size="lg"
                variant="secondary"
                className="min-h-11"
                disabled={!inStock}
                onClick={() => addItem({ ...product, price, inStock })}
              >
                {inStock ? 'Add to cart' : 'Sold out'}
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="min-h-11"
                onClick={() => toggleItem(product)}
              >
                <Heart
                  className={`h-4 w-4 ${
                    isWishlisted(product.id) ? 'fill-accent text-accent' : ''
                  }`}
                />
                Wishlist
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <Card>
            <h2 className="font-heading text-2xl">Reviews</h2>
            <div className="mt-5 space-y-4">
              {reviews.length === 0 && (
                <p className="text-sm text-text-secondary">No reviews yet.</p>
              )}
              {reviews.map((review) => (
                <div key={review.id} className="border-b border-secondary/40 pb-4 last:border-0">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium text-text-primary">
                      {review.user || review.profiles?.full_name || 'Customer'}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {review.date || String(review.created_at || '').slice(0, 10)}
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-accent">{review.rating} / 5</p>
                  <p className="mt-2 text-sm text-text-secondary">{review.comment}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <h2 className="font-heading text-2xl">Write a review</h2>
            {!isAuthenticated ? (
              <p className="mt-5 text-sm text-text-secondary">
                Please login to write a review.{' '}
                <Link to="/login" className="font-medium text-primary hover:underline">
                  Login
                </Link>
              </p>
            ) : !isCustomer ? (
              <p className="mt-5 text-sm text-text-secondary">
                Only customer accounts can submit product reviews.
              </p>
            ) : (
              <form className="mt-5 space-y-4" onSubmit={handleReviewSubmit}>
                <Alert variant="error">{reviewForm.error}</Alert>
                <Alert variant="success">{reviewForm.success}</Alert>
                <label className="block text-sm font-medium text-text-primary">
                  Rating
                  <select
                    name="rating"
                    value={reviewForm.values.rating}
                    onChange={reviewForm.handleChange}
                    className="mt-1.5 w-full rounded-lg border border-secondary/70 bg-white px-4 py-2.5 text-sm"
                  >
                    {[5, 4, 3, 2, 1].map((value) => (
                      <option key={value} value={value}>
                        {value} stars
                      </option>
                    ))}
                  </select>
                </label>
                <Textarea
                  label="Comment"
                  name="comment"
                  value={reviewForm.values.comment}
                  onChange={reviewForm.handleChange}
                  required
                />
                <Button type="submit" loading={reviewForm.loading}>
                  Submit review
                </Button>
              </form>
            )}
          </Card>
        </div>
      </Container>
    </section>
  )
}

export default ProductDetail
