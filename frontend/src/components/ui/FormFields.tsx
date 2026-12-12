import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'

interface BaseFieldProps {
  label: string
  id: string
  error?: string
  hint?: string
}

export function InputField({
  label,
  id,
  error,
  hint,
  className = '',
  ...props
}: BaseFieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-[#172534]">
        {label}
      </label>
      <input
        id={id}
        className={`min-h-11 w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-[#172534] placeholder:text-[#536273]/70 focus:border-[#104f59] focus:outline-none focus:ring-2 focus:ring-[#104f59]/20 ${
          error ? 'border-[#c91f42]' : 'border-[#cbd5e1]'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p className="text-xs font-medium text-[#c91f42]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#536273]">{hint}</p>
      ) : null}
    </div>
  )
}

export function SelectField({
  label,
  id,
  error,
  children,
  className = '',
  ...props
}: BaseFieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-[#172534]">
        {label}
      </label>
      <select
        id={id}
        className={`min-h-11 w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-[#172534] focus:border-[#104f59] focus:outline-none focus:ring-2 focus:ring-[#104f59]/20 ${
          error ? 'border-[#c91f42]' : 'border-[#cbd5e1]'
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      {error ? <p className="text-xs font-medium text-[#c91f42]">{error}</p> : null}
    </div>
  )
}

export function TextareaField({
  label,
  id,
  error,
  className = '',
  ...props
}: BaseFieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-[#172534]">
        {label}
      </label>
      <textarea
        id={id}
        className={`min-h-[88px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#172534] placeholder:text-[#536273]/70 focus:border-[#104f59] focus:outline-none focus:ring-2 focus:ring-[#104f59]/20 ${
          error ? 'border-[#c91f42]' : 'border-[#cbd5e1]'
        } ${className}`}
        {...props}
      />
      {error ? <p className="text-xs font-medium text-[#c91f42]">{error}</p> : null}
    </div>
  )
}
