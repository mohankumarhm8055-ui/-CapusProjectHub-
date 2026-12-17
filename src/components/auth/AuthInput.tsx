import React, { useState } from 'react'
import { Eye, EyeOff, AlertCircle } from 'lucide-react'

interface AuthInputProps {
  id: string
  label: string
  type?: 'text' | 'email' | 'password'
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
  error?: string
  icon?: React.ComponentType<{ className?: string }>
  autoComplete?: string
  disabled?: boolean
  helperText?: string
}

export const AuthInput: React.FC<AuthInputProps> = ({
  id,
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  required = false,
  error,
  icon: Icon,
  autoComplete,
  disabled = false,
  helperText,
}) => {
  const [showPassword, setShowPassword] = useState(false)
  const isPassword = type === 'password'
  const computedType = isPassword ? (showPassword ? 'text' : 'password') : type

  return (
    <div className="w-full space-y-1.5 text-left">
      <div className="flex items-center justify-between">
        <label
          htmlFor={id}
          className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300"
        >
          {label}
          {required && <span className="text-rose-500 ml-1">*</span>}
        </label>
        {helperText && !error && (
          <span className="text-[11px] text-slate-400 dark:text-zinc-500">{helperText}</span>
        )}
      </div>

      <div className="relative rounded-xl transition-all">
        {/* Leading Icon */}
        {Icon && (
          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none">
            <Icon className="w-4 h-4" />
          </div>
        )}

        {/* Input Element */}
        <input
          id={id}
          name={id}
          type={computedType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          autoComplete={autoComplete}
          disabled={disabled}
          className={`w-full py-2.5 text-sm font-medium rounded-xl bg-slate-50 dark:bg-zinc-900 border transition-all duration-150 focus:outline-none focus:bg-white dark:focus:bg-zinc-950 ${
            Icon ? 'pl-10' : 'pl-3.5'
          } ${isPassword ? 'pr-11' : 'pr-3.5'} ${
            error
              ? 'border-rose-300 dark:border-rose-500/50 text-rose-950 dark:text-rose-200 focus:border-rose-500 focus:ring-3 focus:ring-rose-500/15'
              : 'border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-[#6658FF] focus:ring-3 focus:ring-[#6658FF]/15'
          } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
        />

        {/* Show/Hide Password Toggle Button */}
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 hover:text-slate-700 dark:hover:text-zinc-200 transition-colors p-1 rounded-md focus:outline-none cursor-pointer"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Inline Validation Error Message */}
      {error && (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 animate-in fade-in slide-in-from-top-1 duration-150">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}

export default AuthInput
