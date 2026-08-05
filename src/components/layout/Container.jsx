import { cn } from '../../utils/cn'

function Container({ children, className = '', as: Component = 'div', ...props }) {
  return (
    <Component className={cn('container-vaahay', className)} {...props}>
      {children}
    </Component>
  )
}

export default Container
