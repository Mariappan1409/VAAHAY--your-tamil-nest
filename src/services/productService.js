import { categories, mockReviews, products } from '../data/products'

const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms))

export async function getCategories() {
  await delay()
  return categories
}

export async function getProducts({
  search = '',
  category = '',
  minPrice = 0,
  maxPrice = Infinity,
  inStockOnly = false,
  sort = 'featured',
} = {}) {
  await delay()

  let result = [...products]

  if (search.trim()) {
    const query = search.toLowerCase()
    result = result.filter(
      (product) =>
        product.name.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query) ||
        product.seller.toLowerCase().includes(query),
    )
  }

  if (category) {
    result = result.filter((product) => product.category === category)
  }

  result = result.filter(
    (product) => product.price >= minPrice && product.price <= maxPrice,
  )

  if (inStockOnly) {
    result = result.filter((product) => product.inStock)
  }

  switch (sort) {
    case 'price-asc':
      result.sort((a, b) => a.price - b.price)
      break
    case 'price-desc':
      result.sort((a, b) => b.price - a.price)
      break
    case 'rating':
      result.sort((a, b) => b.rating - a.rating)
      break
    default:
      break
  }

  return result
}

export async function getProductById(id) {
  await delay()
  return products.find((product) => product.id === id) || null
}

export async function getProductReviews(productId) {
  await delay()
  return mockReviews.filter((review) => review.productId === productId)
}

export function getCategoryName(categoryId) {
  return categories.find((item) => item.id === categoryId)?.name || categoryId
}
