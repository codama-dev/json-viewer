import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Copy, Search } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ShareModal, isShareDismissed } from '@/components/ShareModal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/pages/PageHeader'

const SAMPLE_JSON = {
  name: 'Codama',
  type: 'Software Agency',
  founded: 2020,
  active: true,
  services: ['Web Apps', 'Mobile Apps', 'AI Integration', 'Data & BI'],
  team: [
    { name: 'Nadav', role: 'CEO' },
    { name: 'Ronen', role: 'CTO' },
  ],
  contact: {
    website: 'https://codama.dev',
    email: 'info@codama.dev',
    social: {
      linkedin: 'codama-dev',
      github: 'codama-dev',
    },
  },
  clients: null,
}

// --- Stats computation ---

interface JsonStats {
  totalKeys: number
  maxDepth: number
  arrays: number
  objects: number
}

function computeStats(value: unknown, depth = 0): JsonStats {
  if (Array.isArray(value)) {
    let stats: JsonStats = { totalKeys: 0, maxDepth: depth, arrays: 1, objects: 0 }
    for (const item of value) {
      const child = computeStats(item, depth + 1)
      stats = {
        totalKeys: stats.totalKeys + child.totalKeys,
        maxDepth: Math.max(stats.maxDepth, child.maxDepth),
        arrays: stats.arrays + child.arrays,
        objects: stats.objects + child.objects,
      }
    }
    return stats
  }
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>)
    let stats: JsonStats = { totalKeys: keys.length, maxDepth: depth, arrays: 0, objects: 1 }
    for (const key of keys) {
      const child = computeStats((value as Record<string, unknown>)[key], depth + 1)
      stats = {
        totalKeys: stats.totalKeys + child.totalKeys,
        maxDepth: Math.max(stats.maxDepth, child.maxDepth),
        arrays: stats.arrays + child.arrays,
        objects: stats.objects + child.objects,
      }
    }
    return stats
  }
  return { totalKeys: 0, maxDepth: depth, arrays: 0, objects: 0 }
}

// --- Search matching ---

function matchesSearch(key: string, value: unknown, query: string): boolean {
  const q = query.toLowerCase()
  if (key.toLowerCase().includes(q)) return true
  if (value === null) return 'null'.includes(q)
  if (typeof value === 'string') return value.toLowerCase().includes(q)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).toLowerCase().includes(q)
  return false
}

function subtreeMatchesSearch(key: string, value: unknown, query: string): boolean {
  if (!query) return true
  if (matchesSearch(key, value, query)) return true
  if (Array.isArray(value)) {
    return value.some((item, i) => subtreeMatchesSearch(String(i), item, query))
  }
  if (value !== null && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).some(([k, v]) =>
      subtreeMatchesSearch(k, v, query)
    )
  }
  return false
}

// --- Highlight ---

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>
  const idx = text.toLowerCase().indexOf(query.toLowerCase())
  if (idx === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-yellow-200 px-0.5 dark:bg-yellow-700">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  )
}

// --- Tree Node ---

interface TreeNodeProps {
  keyName: string
  value: unknown
  path: string[]
  expandedPaths: Set<string>
  toggleExpand: (path: string) => void
  onSelectPath: (path: string[]) => void
  searchQuery: string
  depth: number
}

function getTypeColor(value: unknown): string {
  if (value === null) return 'text-gray-400'
  switch (typeof value) {
    case 'string':
      return 'text-green-600 dark:text-green-400'
    case 'number':
      return 'text-blue-600 dark:text-blue-400'
    case 'boolean':
      return 'text-orange-500 dark:text-orange-400'
    default:
      return 'text-foreground'
  }
}

function formatValue(value: unknown): string {
  if (value === null) return 'null'
  if (typeof value === 'string') return `"${value}"`
  return String(value)
}

function TreeNode({
  keyName,
  value,
  path,
  expandedPaths,
  toggleExpand,
  onSelectPath,
  searchQuery,
  depth,
}: TreeNodeProps) {
  const { t } = useTranslation()
  const pathStr = path.join('.')
  const isExpanded = expandedPaths.has(pathStr)

  // Filter out non-matching subtrees when searching
  if (searchQuery && !subtreeMatchesSearch(keyName, value, searchQuery)) {
    return null
  }

  const isObject = value !== null && typeof value === 'object' && !Array.isArray(value)
  const isArray = Array.isArray(value)

  if (isObject || isArray) {
    const entries = isArray
      ? value.map((v, i) => [String(i), v] as [string, unknown])
      : Object.entries(value as Record<string, unknown>)
    const count = entries.length
    const label = isArray ? `[${count} ${t('tool.items')}]` : `{${count}}`
    const bracket = isArray ? '[]' : '{}'

    return (
      <div dir="ltr">
        <button
          type="button"
          onClick={() => {
            toggleExpand(pathStr)
            onSelectPath(path)
          }}
          className="group flex w-full items-center gap-1 rounded px-1 py-0.5 text-left text-sm hover:bg-accent/50"
          style={{ paddingInlineStart: `${depth * 16 + 4}px` }}
        >
          {isExpanded ? (
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className="font-medium text-foreground">
            <HighlightText text={keyName} query={searchQuery} />
          </span>
          <span className="text-muted-foreground">
            {bracket[0]} <span className="text-xs">{label}</span> {bracket[1]}
          </span>
        </button>
        {isExpanded && (
          <div>
            {entries.map(([k, v]) => (
              <TreeNode
                key={k}
                keyName={k}
                value={v}
                path={[...path, k]}
                expandedPaths={expandedPaths}
                toggleExpand={toggleExpand}
                onSelectPath={onSelectPath}
                searchQuery={searchQuery}
                depth={depth + 1}
              />
            ))}
          </div>
        )}
      </div>
    )
  }

  // Leaf node
  const displayValue = formatValue(value)
  const colorClass = getTypeColor(value)

  const handleCopy = async () => {
    try {
      const copyVal = typeof value === 'string' ? value : String(value)
      await navigator.clipboard.writeText(copyVal)
      toast.success(t('tool.copiedToClipboard'))
    } catch {
      toast.error(t('tool.copyFailed'))
    }
  }

  return (
    <div
      dir="ltr"
      className="group flex items-center gap-1 rounded px-1 py-0.5 text-sm hover:bg-accent/50"
      style={{ paddingInlineStart: `${depth * 16 + 24}px` }}
    >
      <span className="font-medium text-foreground">
        <HighlightText text={keyName} query={searchQuery} />
      </span>
      <span className="text-muted-foreground">:</span>
      <button
        type="button"
        onClick={() => {
          onSelectPath([...path])
          handleCopy()
        }}
        className={`cursor-pointer truncate ${colorClass}`}
        title={`${t('tool.copy')}: ${displayValue}`}
      >
        <HighlightText text={displayValue} query={searchQuery} />
      </button>
      <button
        type="button"
        onClick={handleCopy}
        className="ml-1 opacity-0 transition-opacity group-hover:opacity-100"
        title={t('tool.copy')}
      >
        <Copy className="size-3.5 text-muted-foreground hover:text-foreground" />
      </button>
    </div>
  )
}

// --- Collect all expandable paths ---

function collectExpandablePaths(value: unknown, path: string[] = ['root']): string[] {
  const paths: string[] = []
  if (Array.isArray(value)) {
    paths.push(path.join('.'))
    value.forEach((item, i) => {
      paths.push(...collectExpandablePaths(item, [...path, String(i)]))
    })
  } else if (value !== null && typeof value === 'object') {
    paths.push(path.join('.'))
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      paths.push(...collectExpandablePaths(v, [...path, k]))
    }
  }
  return paths
}

// --- Main ---

export function ToolPage() {
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const [parsedJson, setParsedJson] = useState<unknown>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set())
  const [selectedPath, setSelectedPath] = useState<string[]>(['root'])
  const [searchQuery, setSearchQuery] = useState('')
  const [shareOpen, setShareOpen] = useState(false)
  const hasShownShareRef = useRef(false)

  const handleParse = useCallback(
    (text: string) => {
      setInput(text)
      if (!text.trim()) {
        setParsedJson(null)
        setParseError(null)
        setExpandedPaths(new Set())
        setSelectedPath(['root'])
        return
      }
      try {
        const parsed = JSON.parse(text)
        setParsedJson(parsed)
        setParseError(null)
        // Expand first level
        const firstLevel = new Set<string>()
        firstLevel.add('root')
        if (Array.isArray(parsed)) {
          parsed.forEach((_, i) => firstLevel.add(`root.${i}`))
        } else if (parsed !== null && typeof parsed === 'object') {
          for (const k of Object.keys(parsed as Record<string, unknown>)) {
            firstLevel.add(`root.${k}`)
          }
        }
        setExpandedPaths(firstLevel)
        setSelectedPath(['root'])
        // Show share modal on first successful parse
        if (!hasShownShareRef.current && !isShareDismissed()) {
          hasShownShareRef.current = true
          setTimeout(() => setShareOpen(true), 1500)
        }
      } catch (e) {
        setParsedJson(null)
        setParseError(e instanceof Error ? e.message : String(e))
      }
    },
    []
  )

  const handleLoadSample = useCallback(() => {
    const text = JSON.stringify(SAMPLE_JSON, null, 2)
    handleParse(text)
  }, [handleParse])

  const toggleExpand = useCallback((path: string) => {
    setExpandedPaths(prev => {
      const next = new Set(prev)
      if (next.has(path)) {
        next.delete(path)
      } else {
        next.add(path)
      }
      return next
    })
  }, [])

  const expandAll = useCallback(() => {
    if (parsedJson === null) return
    const all = collectExpandablePaths(parsedJson)
    setExpandedPaths(new Set(all))
  }, [parsedJson])

  const collapseAll = useCallback(() => {
    setExpandedPaths(new Set(['root']))
  }, [])

  const stats = useMemo<JsonStats | null>(() => {
    if (parsedJson === null && !parseError) return null
    if (parsedJson === null) return null
    return computeStats(parsedJson)
  }, [parsedJson, parseError])

  return (
    <div className="space-y-8">
      <PageHeader />

      <div className="mx-auto max-w-7xl px-4">
        {/* Stats bar */}
        {stats && (
          <div className="mb-4 flex flex-wrap items-center justify-center gap-4 rounded-lg border bg-card p-3 text-sm shadow-sm">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground">{t('tool.totalKeys')}:</span>
              <span className="font-semibold text-foreground">{stats.totalKeys}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground">{t('tool.maxDepth')}:</span>
              <span className="font-semibold text-foreground">{stats.maxDepth}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground">{t('tool.objects')}:</span>
              <span className="font-semibold text-foreground">{stats.objects}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-muted-foreground">{t('tool.arrays')}:</span>
              <span className="font-semibold text-foreground">{stats.arrays}</span>
            </div>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Left panel: JSON input */}
          <div className="flex flex-col rounded-xl border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="font-semibold text-foreground text-sm">{t('tool.input')}</h2>
              <Button variant="outline" size="sm" onClick={handleLoadSample}>
                {t('tool.loadSample')}
              </Button>
            </div>
            <div className="flex-1 p-4">
              <textarea
                dir="ltr"
                className="h-full min-h-[400px] w-full resize-none rounded-lg border bg-background p-3 font-mono text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring lg:min-h-[500px]"
                placeholder={t('tool.placeholder')}
                value={input}
                onChange={e => handleParse(e.target.value)}
                spellCheck={false}
              />
            </div>
            {parseError && (
              <div className="border-t px-4 py-2">
                <p dir="ltr" className="text-destructive text-sm">
                  {t('tool.invalidJson')}: {parseError}
                </p>
              </div>
            )}
          </div>

          {/* Right panel: Tree view */}
          <div className="flex flex-col rounded-xl border bg-card shadow-sm">
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <h2 className="font-semibold text-foreground text-sm">{t('tool.tree')}</h2>
              <div className="flex-1" />
              {parsedJson !== null && (
                <>
                  <Button variant="outline" size="sm" onClick={expandAll} title={t('tool.expandAll')}>
                    <ChevronsUpDown className="size-4" />
                    <span className="hidden sm:inline">{t('tool.expandAll')}</span>
                  </Button>
                  <Button variant="outline" size="sm" onClick={collapseAll} title={t('tool.collapseAll')}>
                    <ChevronsDownUp className="size-4" />
                    <span className="hidden sm:inline">{t('tool.collapseAll')}</span>
                  </Button>
                </>
              )}
            </div>

            {/* Search */}
            {parsedJson !== null && (
              <div className="border-b px-4 py-2">
                <div className="relative">
                  <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    dir="ltr"
                    type="text"
                    placeholder={t('tool.searchPlaceholder')}
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-9 text-sm"
                  />
                </div>
              </div>
            )}

            {/* Path breadcrumb */}
            {parsedJson !== null && selectedPath.length > 0 && (
              <div className="border-b px-4 py-2">
                <div dir="ltr" className="flex items-center gap-1 text-xs text-muted-foreground">
                  <span className="font-medium">{t('tool.path')}:</span>
                  {selectedPath.map((segment, i) => (
                    <span key={`${segment}-${i}`} className="flex items-center gap-1">
                      {i > 0 && <span className="text-muted-foreground/50">&gt;</span>}
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono">{segment}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Tree content */}
            <div className="flex-1 overflow-auto p-2" style={{ minHeight: '400px', maxHeight: '600px' }}>
              {parsedJson !== null ? (
                <TreeNode
                  keyName="root"
                  value={parsedJson}
                  path={['root']}
                  expandedPaths={expandedPaths}
                  toggleExpand={toggleExpand}
                  onSelectPath={setSelectedPath}
                  searchQuery={searchQuery}
                  depth={0}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
                  {parseError ? t('tool.invalidJson') : t('tool.placeholder')}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ShareModal open={shareOpen} onOpenChange={setShareOpen} showDismissOption />
    </div>
  )
}
