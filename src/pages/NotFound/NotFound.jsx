import { Home } from 'lucide-react'
import { Container } from '../../components/layout'
import Seo from '../../components/seo/Seo'
import { Button } from '../../components/ui'

function NotFound() {
  return (
    <section className="section-spacing">
      <Seo title="Page not found" description="This VAAHAY page does not exist." noindex />
      <Container className="flex min-h-[50vh] flex-col items-center justify-center text-center">
        <p className="font-hero text-7xl uppercase tracking-wide text-primary sm:text-8xl">
          404
        </p>
        <h1 className="mt-4 font-heading text-3xl text-text-primary sm:text-4xl">
          Page not found
        </h1>
        <p className="mt-3 max-w-md text-sm text-text-secondary sm:text-base">
          The page you’re looking for doesn’t exist or has been moved. Let’s get
          you back to something beautiful.
        </p>
        <Button to="/" size="lg" className="mt-8">
          <Home className="h-4 w-4" />
          Back to Home
        </Button>
      </Container>
    </section>
  )
}

export default NotFound
