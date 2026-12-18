import { useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { X } from 'lucide-react'
import { DatePicker } from '@/components/ui/date-picker'

/* ── 主题词 Tag 输入（逗号分隔存储）──────────────────────────── */
export function KeywordInput({
  value,
  onChange,
}: {
  value?: string
  onChange: (v: string) => void
}) {
  const [input, setInput] = useState('')
  const tags = useMemo(
    () => (value ? value.split(',').map((s) => s.trim()).filter(Boolean) : []),
    [value]
  )

  function addTag() {
    const kw = input.trim()
    if (kw && !tags.includes(kw)) onChange([...tags, kw].join(','))
    setInput('')
  }

  return (
    <div>
      <div className="flex min-h-[40px] flex-wrap items-center gap-1.5 rounded-btn border border-[var(--color-border-light)] p-2 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/50">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-tag bg-[var(--color-bg-soft)] px-2 py-0.5 text-xs font-medium text-primary-dark"
          >
            {tag}
            <button
              type="button"
              aria-label={`删除主题词 ${tag}`}
              onClick={() => onChange(tags.filter((t) => t !== tag).join(','))}
              className="inline-flex rounded-full p-0.5 hover:bg-primary/10"
            >
              <X size={10} />
            </button>
          </span>
        ))}
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addTag()
            }
          }}
          onBlur={addTag}
          enterKeyHint="done"
          placeholder={tags.length === 0 ? '输入后按回车添加' : ''}
          className="min-w-[100px] flex-1 bg-transparent px-1 py-1 text-sm outline-none placeholder:text-[var(--text-faint)]"
        />
      </div>
      <p className="mt-1 text-[11px] text-[var(--text-faint)]">
        多个主题词逐个添加，点击标签右侧 × 删除
      </p>
    </div>
  )
}

/* ── 日期字符串（yyyy-MM-dd）↔ DatePicker ───────────────────── */
export function DateStringField({
  value,
  onChange,
  placeholder,
  disabled,
}: {
  value?: string
  onChange: (v?: string) => void
  placeholder?: string
  disabled?: boolean
}) {
  return (
    <DatePicker
      value={value ? parseISO(value) : undefined}
      onChange={(d) => onChange(d ? format(d, 'yyyy-MM-dd') : undefined)}
      placeholder={placeholder}
      disabled={disabled}
    />
  )
}

export function FieldLabel({
  children,
  required,
}: {
  children: React.ReactNode
  required?: boolean
}) {
  return (
    <label className="mb-1.5 block text-sm font-medium text-slate-body">
      {children}
      {required && <span className="ml-0.5 text-red-700">*</span>}
    </label>
  )
}

export function ErrorText({ message }: { message?: string }) {
  if (!message) return null
  return <p className="mt-1 text-xs text-red-700">{message}</p>
}
