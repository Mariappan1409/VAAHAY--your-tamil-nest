/**
 * Dummy marketplace content for homepage discovery UI.
 * No API — UI foundation only.
 */

export const heroBanners = [
  {
    id: 'b1',
    label: 'Tamil Heritage Collection',
    title: 'Discover the Soul of Tamil Nadu',
    subtitle:
      'Authentic heritage products, wellness essentials, and eco-friendly goods from trusted independent sellers.',
    cta: 'Shop Now',
    ctaSecondary: 'Explore Collection',
    to: '/shop?category=artisan-craft',
    toSecondary: '/categories',
    tone: 'heritage',
    alt: 'Heritage marketplace collection featuring artisan crafts and textiles',
  },
  {
    id: 'b2',
    label: 'Wellness Collection',
    title: 'Natural Products for Everyday Wellbeing',
    subtitle:
      'Ayurveda, herbal kits, and daily rituals curated from verified wellness sellers across the marketplace.',
    cta: 'Explore Wellness',
    ctaSecondary: 'Discover Products',
    to: '/shop?category=wellness',
    toSecondary: '/shop?q=ayurveda',
    tone: 'wellness',
    alt: 'Organic wellness products from independent sellers',
  },
  {
    id: 'b3',
    label: 'Eco-Friendly Living',
    title: 'Better Choices for Sustainable Living',
    subtitle:
      'Shop thoughtful home essentials and eco products from independent makers focused on cleaner living.',
    cta: 'Discover Now',
    ctaSecondary: 'View Collection',
    to: '/shop?category=home-living',
    toSecondary: '/shop?q=eco',
    tone: 'eco',
    alt: 'Eco-friendly lifestyle products for modern homes',
  },
  {
    id: 'b4',
    label: 'Independent Sellers',
    title: 'Shop From Trusted Marketplace Vendors',
    subtitle:
      'Discover unique products from multiple stores — one marketplace, many makers, one premium experience.',
    cta: 'Explore Marketplace',
    ctaSecondary: 'Browse Categories',
    to: '/shop',
    toSecondary: '/categories',
    tone: 'market',
    alt: 'Multi-vendor marketplace featuring independent sellers',
  },
]

export const quickCategories = [
  { id: 'foods', name: 'Foods', icon: 'Utensils', to: '/shop?category=pantry' },
  { id: 'health', name: 'Health', icon: 'HeartPulse', to: '/shop?category=wellness' },
  { id: 'ayurveda', name: 'Ayurveda', icon: 'Leaf', to: '/shop?category=wellness' },
  { id: 'home-decor', name: 'Home Decor', icon: 'Sofa', to: '/shop?category=home-living' },
  { id: 'handicrafts', name: 'Handicrafts', icon: 'Hammer', to: '/shop?category=artisan-craft' },
  { id: 'books', name: 'Books', icon: 'BookOpen', to: '/shop?q=book' },
  { id: 'fashion', name: 'Fashion', icon: 'Shirt', to: '/shop?category=apparel' },
  { id: 'organic', name: 'Organic', icon: 'Sprout', to: '/shop?q=organic' },
  { id: 'kitchen', name: 'Kitchen', icon: 'CookingPot', to: '/shop?category=home-living' },
  { id: 'temple', name: 'Temple Items', icon: 'Flame', to: '/shop?q=brass' },
  { id: 'eco', name: 'Eco Products', icon: 'Recycle', to: '/shop?q=eco' },
  { id: 'kids', name: 'Kids', icon: 'Baby', to: '/shop?q=kids' },
]

export const vendors = [
  {
    id: 'v1',
    name: 'Kaveri Looms',
    location: 'Kanchipuram, TN',
    rating: 4.8,
    products: 86,
    initials: 'KL',
  },
  {
    id: 'v2',
    name: 'Nilgiri Botanics',
    location: 'Coonoor, TN',
    rating: 4.7,
    products: 64,
    initials: 'NB',
  },
  {
    id: 'v3',
    name: 'Chola Metals',
    location: 'Thanjavur, TN',
    rating: 4.9,
    products: 52,
    initials: 'CM',
  },
  {
    id: 'v4',
    name: 'Madurai Pantry',
    location: 'Madurai, TN',
    rating: 4.6,
    products: 118,
    initials: 'MP',
  },
  {
    id: 'v5',
    name: 'Coastal Weave',
    location: 'Pondicherry',
    rating: 4.5,
    products: 73,
    initials: 'CW',
  },
  {
    id: 'v6',
    name: 'Earth & Fire Studio',
    location: 'Auroville',
    rating: 4.8,
    products: 41,
    initials: 'EF',
  },
  {
    id: 'v7',
    name: 'Palm & Reed',
    location: 'Chettinad, TN',
    rating: 4.4,
    products: 37,
    initials: 'PR',
  },
]

export const popularCollections = [
  {
    id: 'c1',
    name: 'Organic Living',
    subtitle: 'Clean essentials from eco sellers',
    to: '/shop?q=organic',
  },
  {
    id: 'c2',
    name: 'Tamil Heritage',
    subtitle: 'Craft & culture across stores',
    to: '/shop?category=artisan-craft',
  },
  {
    id: 'c3',
    name: 'Traditional Foods',
    subtitle: 'Pantry finds from local brands',
    to: '/shop?category=pantry',
  },
  {
    id: 'c4',
    name: 'Healthy Snacks',
    subtitle: 'Everyday wellness bites',
    to: '/shop?category=wellness',
  },
  {
    id: 'c5',
    name: 'Natural Beauty',
    subtitle: 'Botanical care routines',
    to: '/shop?category=wellness',
  },
  {
    id: 'c6',
    name: 'Eco Friendly',
    subtitle: 'Sustainable home picks',
    to: '/shop?category=home-living',
  },
]

export const popularSearches = [
  'sesame oil',
  'handloom',
  'ayurveda',
  'brass bowl',
  'organic soap',
  'gift set',
  'cotton kurta',
  'spice box',
]

export const searchSuggestions = [
  'Handloom cotton throw',
  'Herbal wellness kit',
  'Cold-pressed oils',
  'Brass home accents',
  'Festival gift hampers',
  'Ayurvedic body oil',
  'Organic pantry staples',
  'Clay dinnerware',
]
