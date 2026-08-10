import { useState } from 'react'

export function useForm(initialValues) {
  const [values, setValues] = useState(initialValues)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  function handleChange(event) {
    const { name, value, type, checked, files } = event.target
    setValues((prev) => ({
      ...prev,
      [name]:
        type === 'checkbox' ? checked : type === 'file' ? files?.[0]?.name || '' : value,
    }))
  }

  function reset(next = initialValues) {
    setValues(next)
    setError('')
    setSuccess('')
  }

  return {
    values,
    setValues,
    error,
    setError,
    success,
    setSuccess,
    loading,
    setLoading,
    handleChange,
    reset,
  }
}
