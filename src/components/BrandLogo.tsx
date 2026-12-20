import React from 'react'

interface BrandLogoProps {
  className?: string
  iconSize?: 'sm' | 'md' | 'lg'
  inverted?: boolean
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = '',
  iconSize = 'md',
  inverted = false,
}) => {
  const sizeMap = {
    sm: 'w-7 h-7 text-[11px]',
    md: 'w-7 h-7 min-[360px]:w-8 min-[360px]:h-8 text-[11px] min-[360px]:text-xs',
    lg: 'w-10 h-10 text-sm',
  }

  return (
    <div className={`inline-flex items-center gap-1.5 min-[360px]:gap-2 md:gap-2.5 group select-none shrink-0 whitespace-nowrap ${className}`}>
      <div
        className={`${sizeMap[iconSize]} rounded-lg border border-[#6658FF]/35 bg-[#6658FF]/10 dark:border-[#7C70FF]/40 dark:bg-[#7C70FF]/15 flex items-center justify-center font-mono font-semibold text-[#5B4DF5] dark:text-[#9D95FF] transition-transform duration-200 group-hover:scale-[1.03] shrink-0`}
      >
        <span>&lt;/&gt;</span>
      </div>

      <div className="flex flex-col leading-none">
        <span
          className={`font-sans font-semibold tracking-tight text-[14px] min-[360px]:text-[15px] md:text-base leading-tight whitespace-nowrap ${
            inverted ? 'text-white' : 'text-slate-900 dark:text-zinc-50'
          }`}
        >
          CampusProjectHub
        </span>
        <span
          className={`hidden md:block text-[10px] tracking-wider uppercase font-medium whitespace-nowrap ${
            inverted ? 'text-slate-400' : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          Academic Platform
        </span>
      </div>
    </div>
  )
}

export default BrandLogo
