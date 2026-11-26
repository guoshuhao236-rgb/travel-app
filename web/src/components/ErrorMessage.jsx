export default function ErrorMessage({ children }) {
  if (!children) return null
  return (
    <p className="notice notice-danger" role="alert">
      {children}
    </p>
  )
}
