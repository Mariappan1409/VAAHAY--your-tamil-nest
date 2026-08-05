import { Link } from 'react-router-dom'
import {
  BadgeCheck,
  Globe2,
  Leaf,
  Package,
  Sparkles,
  Star,
} from 'lucide-react'
import { Container } from '../../components/layout'
import { SectionTitle } from '../../components/common'
import { Badge, Button, Card, Input } from '../../components/ui'

const categories = [
  { name: 'Home & Living', count: '48 items' },
  { name: 'Wellness', count: '32 items' },
  { name: 'Artisan Craft', count: '56 items' },
  { name: 'Pantry Essentials', count: '27 items' },
]

const products = [
  { name: 'Handloom Cotton Throw', price: '$68', tag: 'New' },
  { name: 'Herbal Wellness Kit', price: '$42', tag: 'Popular' },
  { name: 'Brass Accent Bowl', price: '$54', tag: 'Curated' },
  { name: 'Cold-Pressed Sesame Oil', price: '$28', tag: 'Best Seller' },
]

const reasons = [
  {
    icon: Leaf,
    title: 'Rooted in authenticity',
    description:
      'Every collection is thoughtfully curated from trusted Tamil makers and heritage crafts.',
  },
  {
    icon: BadgeCheck,
    title: 'Premium quality standards',
    description:
      'Clean presentation, verified sellers, and products chosen for lasting everyday use.',
  },
  {
    icon: Globe2,
    title: 'Designed for the world',
    description:
      'A modern shopping experience that feels familiar anywhere — refined, calm, and clear.',
  },
  {
    icon: Package,
    title: 'Seamless discovery',
    description:
      'Browse by mood, craft, or category with a marketplace built for effortless browsing.',
  },
]

const testimonials = [
  {
    quote:
      'VAAHAY feels like a boutique, not a marketplace. Everything is calm, curated, and beautiful.',
    name: 'Aanya R.',
    role: 'Interior Designer',
  },
  {
    quote:
      'The packaging and product quality made gifting effortless. It already feels like a brand I trust.',
    name: 'Marcus L.',
    role: 'Frequent Shopper',
  },
  {
    quote:
      'As a seller, the brand tone is exactly right — premium without being loud or overdone.',
    name: 'Priya S.',
    role: 'Artisan Partner',
  },
]

function Home() {
  return (
    <>
      {/* Hero */}
      <section className="section-spacing pt-8 sm:pt-12">
        <Container>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
            <div>
              <Badge variant="secondary" className="mb-5">
                <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                Your Tamil Nest
              </Badge>
              <h1 className="font-hero text-5xl uppercase leading-[1.05] tracking-wide text-text-primary sm:text-6xl lg:text-7xl">
                Heritage,
                <br />
                reimagined
              </h1>
              <p className="mt-5 max-w-lg text-base leading-relaxed text-text-secondary sm:text-lg">
                Discover a refined marketplace of artisan goods, wellness
                essentials, and modern Tamil living — crafted for a global home.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button to="/shop" size="lg">
                  Explore Shop
                </Button>
                <Button to="/become-seller" variant="outline" size="lg">
                  Become a Seller
                </Button>
              </div>
            </div>

            <div
              className="placeholder-media min-h-[320px] w-full shadow-soft sm:min-h-[420px] lg:min-h-[480px]"
              aria-hidden="true"
            >
              <div className="text-center">
                <p className="font-heading text-2xl text-primary">Hero Visual</p>
                <p className="mt-2 text-sm">Image placeholder</p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Featured Categories */}
      <section className="section-spacing bg-white/60">
        <Container>
          <SectionTitle
            eyebrow="Browse"
            title="Featured Categories"
            description="Start with collections that capture the quiet elegance of Tamil living."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((category) => (
              <Link key={category.name} to="/categories" className="block h-full">
                <Card className="h-full overflow-hidden p-0" padding={false}>
                  <div className="placeholder-media h-40 rounded-none rounded-t-lg">
                    <span className="text-sm">Category</span>
                  </div>
                  <div className="p-5">
                    <h3 className="font-heading text-xl text-text-primary">
                      {category.name}
                    </h3>
                    <p className="mt-1 text-sm text-text-secondary">
                      {category.count}
                    </p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* Featured Products */}
      <section className="section-spacing">
        <Container>
          <SectionTitle
            eyebrow="Curated"
            title="Featured Products"
            description="A preview of the kinds of pieces you’ll discover across VAAHAY."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <Card key={product.name} className="overflow-hidden p-0" padding={false}>
                <div className="placeholder-media relative h-52 rounded-none rounded-t-lg">
                  <Badge variant="accent" className="absolute left-3 top-3">
                    {product.tag}
                  </Badge>
                  <span className="text-sm">Product</span>
                </div>
                <div className="p-5">
                  <h3 className="font-heading text-xl text-text-primary">
                    {product.name}
                  </h3>
                  <p className="mt-2 text-sm font-medium text-primary">
                    {product.price}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Why Choose VAAHAY */}
      <section className="section-spacing bg-white/60">
        <Container>
          <SectionTitle
            eyebrow="Why VAAHAY"
            title="Why Choose VAAHAY"
            description="A marketplace experience shaped by clarity, craft, and calm confidence."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {reasons.map(({ icon: Icon, title, description }) => (
              <Card key={title}>
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-lg bg-primary/8 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-heading text-xl text-text-primary">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">
                  {description}
                </p>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Become Seller Banner */}
      <section className="section-spacing">
        <Container>
          <div className="overflow-hidden rounded-lg bg-primary px-6 py-12 text-white shadow-card sm:px-10 sm:py-14 lg:px-14">
            <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-secondary">
                  For makers & brands
                </p>
                <h2 className="mt-3 font-hero text-4xl uppercase tracking-wide sm:text-5xl">
                  Grow with VAAHAY
                </h2>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
                  Join a premium multi-vendor space built for artisans and
                  modern brands ready to reach a thoughtful global audience.
                </p>
                <div className="mt-8">
                  <Button to="/become-seller" size="lg">
                    Start Selling
                  </Button>
                </div>
              </div>
              <div
                className="placeholder-media min-h-[220px] border border-white/10 bg-white/10 text-white/80"
                aria-hidden="true"
              >
                <span className="text-sm">Seller banner visual</span>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Testimonials */}
      <section className="section-spacing bg-white/60">
        <Container>
          <SectionTitle
            eyebrow="Voices"
            title="What People Are Saying"
            description="Placeholder testimonials for the Phase 1 UI foundation."
          />
          <div className="grid gap-4 md:grid-cols-3">
            {testimonials.map((item) => (
              <Card key={item.name}>
                <div className="mb-4 flex gap-1 text-accent">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star key={index} className="h-4 w-4 fill-accent" />
                  ))}
                </div>
                <p className="text-sm leading-relaxed text-text-secondary">
                  “{item.quote}”
                </p>
                <div className="mt-6">
                  <p className="font-heading text-lg text-text-primary">
                    {item.name}
                  </p>
                  <p className="text-xs text-text-secondary">{item.role}</p>
                </div>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Newsletter */}
      <section className="section-spacing">
        <Container>
          <Card className="mx-auto max-w-3xl text-center">
            <SectionTitle
              className="mb-6"
              title="Stay Close to VAAHAY"
              description="Get curated drops, new maker stories, and seasonal collections in your inbox."
            />
            <form
              className="mx-auto flex max-w-lg flex-col gap-3 sm:flex-row"
              onSubmit={(event) => event.preventDefault()}
            >
              <Input
                type="email"
                name="home-newsletter"
                placeholder="Enter your email"
                aria-label="Email for newsletter"
                containerClassName="flex-1"
              />
              <Button type="submit" variant="secondary">
                Subscribe
              </Button>
            </form>
          </Card>
        </Container>
      </section>
    </>
  )
}

export default Home
