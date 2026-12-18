import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { toast } from 'sonner'
import {
  ArrowLeft,
  FolderCheck,
  ArrowRight,
  FileCheck,
  FileText,
  Loader2,
  Plus,
  Paperclip,
  ListOrdered,
  ChevronDown,
} from 'lucide-react'

import PageHeader from '@/components/PageHeader'
import BottomActionBar from '@/components/BottomActionBar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NumberInput } from '@/components/ui/number-input'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import FileEditDrawer from '@/components/file/FileEditDrawer'
import FileDetailDrawer from '@/components/file/FileDetailDrawer'
import { DateStringField, FieldLabel, ErrorText } from '@/components/file/fields'
import { VolumeApi, type ArchiveVolumeSaveDTO } from '@/api/volume'
import { FileApi } from '@/api/file'
import type { ArchiveFileListVO } from '@/types/vo'
import { useAuthStore } from '@/stores/authStore'
import { useDictStore } from '@/stores/dictStore'
import { cn } from '@/lib/utils'
import { useMobile } from '@/hooks/useMobile'

/* ── 常量 ───────────────────────────────────────────────────── */
const CURRENT_YEAR = new Date().getFullYear()
const YEAR_OPTIONS = Array.from(
  { length: CURRENT_YEAR - 2017 },
  (_, i) => String(CURRENT_YEAR - i)
)

const STATUS_TAG: Record<number, { text: string; className: string }> = {
  0: { text: '草稿', className: 'bg-[var(--color-bg-soft)] text-slate-body' },
  1: { text: '待审核', className: 'bg-yellow-500/15 text-yellow-300' },
  2: { text: '待确认', className: 'bg-blue-500/15 text-blue-300' },
  3: { text: '已归档', className: 'bg-emerald-500/15 text-emerald-300' },
}

/* ── Zod 校验 ───────────────────────────────────────────────── */
const formSchema = z.object({
  fondsNo: z.string().min(1, '请选择全宗号'),
  year: z.string().min(1, '请选择年度'),
  categoryL1: z.string().min(1, '请选择一级类目'),
  categoryL2: z.string().optional(),
  categoryL3: z.string().optional(),
  deviceCode: z.string().optional(),
  volumeTitle: z.string().min(1, '请输入案卷题名').max(200, '不超过 200 字'),
  compileUnit: z.string().optional(),
  securityLevel: z.string().optional(),
  retentionPeriod: z.string().optional(),
  copies: z.number().min(1, '件数最小为 1'),
  totalPages: z.number().optional(),
  compiler: z.string().optional(),
  compileDate: z.string().optional(),
  reviewer: z.string().optional(),
  archiveDate: z.string().optional(),
  remark: z.string().optional(),
  notes: z.string().optional(),
})

type FormData = z.infer<typeof formSchema>

/** 可选下拉的"不填"项（Radix Select 不允许空串作为选项值） */
const NONE = '__none__'
const toSelect = (v?: string) => v || NONE
const fromSelect = (v: string) => (v === NONE ? '' : v)

/** 拼接档号：全宗号.一级[.二级][.三级][.设备代号].案卷号（与后端 buildArchiveNo 一致） */
function joinArchiveNo(parts: (string | undefined)[], volumeNo: string) {
  return [...parts.filter(Boolean), volumeNo].join('.')
}

/* ── 表单区块组件 ───────────────────────────────────────────── */
/**
 * 表单区块。手机端 collapsible 区块可折叠，defaultCollapsed 只在手机端生效；
 * 电脑端始终展开。折叠时在标题旁显示 collapsedHint（如"已填 2 项"）。
 */
function FormSection({
  title,
  subtitle,
  collapsible,
  defaultCollapsed,
  collapsedHint,
  children,
}: {
  title: string
  subtitle?: string
  collapsible?: boolean
  defaultCollapsed?: boolean
  collapsedHint?: string
  children: React.ReactNode
}) {
  const isMobile = useMobile()
  const [collapsed, setCollapsed] = useState(!!defaultCollapsed)
  const canCollapse = !!collapsible && isMobile
  const hidden = canCollapse && collapsed

  const heading = (
    <div className="flex items-center gap-2">
      <div className="h-4 w-1 rounded-full bg-gradient-to-b from-primary to-primary-dark" />
      <CardTitle className="text-base">{title}</CardTitle>
      {subtitle && <span className="text-xs text-[var(--text-faint)]">{subtitle}</span>}
      {hidden && collapsedHint && (
        <span className="text-xs text-[var(--text-faint)]">· {collapsedHint}</span>
      )}
      {canCollapse && (
        <ChevronDown
          size={18}
          className={cn(
            'ml-auto text-[var(--text-faint)] transition-transform',
            !collapsed && 'rotate-180'
          )}
        />
      )}
    </div>
  )

  return (
    <Card className="shadow-card">
      <CardHeader className={cn('pb-3', hidden && 'pb-4')}>
        {canCollapse ? (
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((v) => !v)}
            className="-my-2 w-full py-2 text-left"
          >
            {heading}
          </button>
        ) : (
          heading
        )}
      </CardHeader>
      {!hidden && <CardContent>{children}</CardContent>}
    </Card>
  )
}

/** 已填写的字段数，用于折叠区块的提示 */
function countFilled(values: unknown[]) {
  return values.filter((v) => v !== undefined && v !== null && String(v).trim() !== '').length
}

/* ── 页面组件 ───────────────────────────────────────────────── */
export default function VolumeEditView() {
  const navigate = useNavigate()
  const { id } = useParams<{ id?: string }>()
  const [searchParams] = useSearchParams()
  const authStore = useAuthStore()
  const dictStore = useDictStore()
  const queryClient = useQueryClient()

  const recordId = id ? Number(id) : undefined
  const isEdit = !!recordId
  const yearFromQuery = searchParams.get('year') ?? undefined

  const [currentStatus, setCurrentStatus] = useState(0)
  const readonly = currentStatus > 0

  /* ── 字典 ─────────────────────────────────────────────────── */
  const fondsNoOptions = dictStore.getItems('fonds_no')
  const categoryL1Options = dictStore.getItems('category_l1')
  const equipCodeOptions = dictStore.getItems('equipment_code')
  const securityOptions = dictStore.getItems('security_level')
  const retentionOptions = dictStore.getItems('retention_period')

  /* ── 表单 ─────────────────────────────────────────────────── */
  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fondsNo: '',
      year: String(CURRENT_YEAR),
      categoryL1: '',
      categoryL2: '',
      categoryL3: '',
      deviceCode: '',
      volumeTitle: '',
      compileUnit: '',
      securityLevel: '',
      retentionPeriod: '',
      copies: 1,
      totalPages: undefined,
      compiler: authStore.userInfo?.nickname ?? '',
      compileDate: '',
      reviewer: '',
      archiveDate: '',
      remark: '',
      notes: '',
    },
  })

  const watchCategoryL1 = form.watch('categoryL1')
  const watchCategoryL2 = form.watch('categoryL2')

  /* ── 类目联动：二级按一级过滤，三级按二级过滤；上级变化时清空下级 ── */
  const categoryL2Options = dictStore.getChildren('category_l2', watchCategoryL1)
  const categoryL3Options = dictStore.getChildren('category_l3', watchCategoryL2)

  function changeCategoryL1(v: string) {
    form.setValue('categoryL1', v, { shouldValidate: true })
    form.setValue('categoryL2', '')
    form.setValue('categoryL3', '')
  }

  function changeCategoryL2(v: string) {
    form.setValue('categoryL2', fromSelect(v))
    form.setValue('categoryL3', '')
  }

  /* ── 编辑回填 ─────────────────────────────────────────────── */
  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ['volume', 'detail', recordId, yearFromQuery],
    queryFn: async () => {
      if (!recordId) return null
      let year = yearFromQuery
      if (!year) {
        const pageRes = await VolumeApi.page({
          current: 1,
          size: 1,
          keyword: String(recordId),
        })
        year = pageRes.records[0]?.year
      }
      if (!year) throw new Error('无法确定案卷年度')
      const d = await VolumeApi.detail(recordId, year)
      setCurrentStatus(d.status)

      form.reset({
        fondsNo: d.fondsNo ?? '',
        year: d.year ?? String(CURRENT_YEAR),
        categoryL1: d.categoryL1 ?? '',
        categoryL2: d.categoryL2 ?? '',
        categoryL3: d.categoryL3 ?? '',
        deviceCode: d.deviceCode ?? '',
        volumeTitle: d.volumeTitle ?? '',
        compileUnit: d.compileUnit ?? '',
        securityLevel: d.securityLevel ?? '',
        retentionPeriod: d.retentionPeriod ?? '',
        copies: d.copies ?? 1,
        totalPages: d.totalPages || undefined,
        compiler: d.compiler ?? '',
        compileDate: d.compileDate ?? '',
        reviewer: d.reviewer ?? '',
        archiveDate: d.archiveDate ?? '',
        remark: d.remark ?? '',
        notes: d.notes ?? '',
      })
      return d
    },
    enabled: isEdit,
    // queryFn 会回填表单，自动重新请求会冲掉未保存的修改
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })

  /* ── 档号预览 ─────────────────────────────────────────────
   * 新建：按分类组合向后端请求推荐案卷号（防抖 300ms）。
   * 编辑：案卷号保持不变，档号随分类变化，前端直接拼接展示。
   */
  const [fondsNo, year, categoryL1, categoryL2, categoryL3, deviceCode] = form.watch([
    'fondsNo',
    'year',
    'categoryL1',
    'categoryL2',
    'categoryL3',
    'deviceCode',
  ])
  const canPreview = !!fondsNo && !!year && !!categoryL1
  const previewKey = JSON.stringify([fondsNo, year, categoryL1, categoryL2, categoryL3, deviceCode])

  const [remotePreview, setRemotePreview] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)

  useEffect(() => {
    if (isEdit || readonly || !canPreview) {
      setRemotePreview('')
      return
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      setPreviewLoading(true)
      try {
        const vo = await VolumeApi.previewNo({
          fondsNo,
          year,
          categoryL1,
          categoryL2: categoryL2 || undefined,
          categoryL3: categoryL3 || undefined,
          deviceCode: deviceCode || undefined,
        })
        if (!cancelled) setRemotePreview(vo.archiveNo)
      } catch {
        // 错误由 http 拦截器统一提示
      } finally {
        if (!cancelled) setPreviewLoading(false)
      }
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // previewKey 汇总了全部分类字段
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, isEdit, readonly, canPreview])

  const archiveNoPreview = useMemo(() => {
    if (!isEdit) return remotePreview
    if (!detail) return ''
    if (readonly || !canPreview) return detail.archiveNo
    return joinArchiveNo([fondsNo, categoryL1, categoryL2, categoryL3, deviceCode], detail.volumeNo)
  }, [isEdit, remotePreview, detail, readonly, canPreview, fondsNo, categoryL1, categoryL2, categoryL3, deviceCode])

  /* ── 卷内文件（草稿保存后可直接录入）──────────────────────── */
  const showFiles = isEdit && !!detail && !readonly
  const { data: files = [], isLoading: filesLoading } = useQuery({
    queryKey: ['file', 'list', detail?.archiveNo, detail?.year],
    queryFn: () => FileApi.listByVolume(detail!.archiveNo, detail!.year),
    enabled: showFiles,
  })
  const [fileEditOpen, setFileEditOpen] = useState(false)
  const [editingFile, setEditingFile] = useState<ArchiveFileListVO | null>(null)
  const [detailFile, setDetailFile] = useState<ArchiveFileListVO | null>(null)

  // 从「保存草稿」跳转过来（#files）时滚动到卷内文件区
  useEffect(() => {
    if (showFiles && window.location.hash === '#files') {
      document.getElementById('volume-files')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [showFiles])

  /* ── 提交操作 ─────────────────────────────────────────────── */
  const saveMutation = useMutation({
    mutationFn: async (payload: ArchiveVolumeSaveDTO) => {
      if (isEdit && recordId) {
        await VolumeApi.update(recordId, payload.year, payload)
        return recordId
      }
      const vo = await VolumeApi.saveDraft(payload)
      return vo.recordId
    },
    onSuccess: (returnedId) => {
      if (isEdit) {
        toast.success('草稿已保存')
        queryClient.invalidateQueries({ queryKey: ['volume', 'detail', recordId] })
        queryClient.invalidateQueries({ queryKey: ['file', 'list'] })
      } else {
        // 进入编辑页后，下方出现「卷内文件」区，可直接录入
        toast.success('草稿已创建，可以继续录入卷内文件')
        navigate(`/volume/edit/${returnedId}?year=${form.getValues('year')}#files`, { replace: true })
      }
    },
  })

  const submitMutation = useMutation({
    mutationFn: async (payload: ArchiveVolumeSaveDTO) => {
      let targetId = recordId
      if (!targetId) {
        const vo = await VolumeApi.saveDraft(payload)
        targetId = vo.recordId
      } else {
        await VolumeApi.update(targetId, payload.year, payload)
      }
      await VolumeApi.submit(targetId, payload.year)
      return targetId
    },
    onSuccess: (targetId) => {
      toast.success('已成功提交审核')
      navigate(`/volume/detail/${targetId}?year=${form.getValues('year')}`)
    },
  })

  function buildPayload(): ArchiveVolumeSaveDTO {
    const data = form.getValues()
    return {
      fondsNo: data.fondsNo,
      year: data.year,
      categoryL1: data.categoryL1,
      // 可选分类传空串而不是 undefined：后端更新时忽略 null，空串才能清掉旧值
      categoryL2: data.categoryL2 || '',
      categoryL3: data.categoryL3 || '',
      deviceCode: data.deviceCode || '',
      volumeTitle: data.volumeTitle,
      compileUnit: data.compileUnit || undefined,
      securityLevel: data.securityLevel || undefined,
      retentionPeriod: data.retentionPeriod || undefined,
      copies: data.copies,
      totalPages: data.totalPages || undefined,
      compiler: data.compiler || undefined,
      compileDate: data.compileDate || undefined,
      reviewer: data.reviewer || undefined,
      archiveDate: data.archiveDate || undefined,
      remark: data.remark || undefined,
      notes: data.notes || undefined,
    }
  }

  function onSaveDraft() {
    form.handleSubmit(() => {
      saveMutation.mutate(buildPayload())
    })()
  }

  function onSubmitForReview() {
    form.handleSubmit(() => {
      if (
        !window.confirm(
          '提交审核后，案卷将进入待审核状态，不可再编辑，确认提交？'
        )
      )
        return
      submitMutation.mutate(buildPayload())
    })()
  }

  /* ── 渲染 ─────────────────────────────────────────────────── */
  const statusTag = STATUS_TAG[currentStatus] ?? STATUS_TAG[0]

  if (detailLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <Loader2 className="animate-spin text-primary" size={32} />
        <p className="mt-3 text-sm text-slate-body">加载案卷数据中…</p>
      </div>
    )
  }

  return (
    <div className="pb-24 md:p-6">
      {/* ── 页头 ─────────────────────────────────────────────── */}
      <div className="mb-4 flex items-center gap-3">
        <PageHeader title={isEdit ? '编辑案卷' : '新建案卷'} />
        {isEdit && (
          <span
            className={cn(
              'inline-flex items-center rounded-tag px-3 py-1 text-xs font-semibold',
              statusTag.className
            )}
          >
            {statusTag.text}
          </span>
        )}
      </div>

      {/* ── 只读提示 ─────────────────────────────────────────── */}
      {readonly && (
        <Alert className="mb-4">
          <AlertDescription>
            该案卷当前状态为「{statusTag.text}」，已提交至审批流程，内容只读。
          </AlertDescription>
        </Alert>
      )}

      <form
        id="volume-form"
        onSubmit={(e) => e.preventDefault()}
        className="mx-auto flex max-w-[1100px] flex-col gap-4"
      >
        {/* ── 第一区：分类定位 ───────────────────────────────── */}
        <FormSection title="分类定位" subtitle="档号组成要素">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* 全宗号 */}
            <div>
              <FieldLabel required>全宗号</FieldLabel>
              <Controller
                name="fondsNo"
                control={form.control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={readonly || isEdit}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="请选择全宗号" />
                    </SelectTrigger>
                    <SelectContent>
                      {fondsNoOptions.map((item) => (
                        <SelectItem key={item.itemValue} value={item.itemValue}>
                          {item.itemLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <ErrorText message={form.formState.errors.fondsNo?.message} />
            </div>

            {/* 年度 */}
            <div>
              <FieldLabel required>年度</FieldLabel>
              <Controller
                name="year"
                control={form.control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={readonly || isEdit}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="请选择年度" />
                    </SelectTrigger>
                    <SelectContent>
                      {YEAR_OPTIONS.map((y) => (
                        <SelectItem key={y} value={y}>
                          {y} 年
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <ErrorText message={form.formState.errors.year?.message} />
            </div>

            {/* 一级类目 */}
            <div>
              <FieldLabel required>一级类目</FieldLabel>
              <Controller
                name="categoryL1"
                control={form.control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={changeCategoryL1}
                    disabled={readonly}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="请选择一级类目" />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryL1Options.map((item) => (
                        <SelectItem key={item.itemValue} value={item.itemValue}>
                          {item.itemLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <ErrorText message={form.formState.errors.categoryL1?.message} />
            </div>

            {/* 二级类目 */}
            <div>
              <FieldLabel>二级类目</FieldLabel>
              <Controller
                name="categoryL2"
                control={form.control}
                render={({ field }) => (
                  <Select
                    value={toSelect(field.value)}
                    onValueChange={changeCategoryL2}
                    disabled={readonly || !watchCategoryL1}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={watchCategoryL1 ? '不选' : '请先选择一级类目'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>不选</SelectItem>
                      {categoryL2Options.map((item) => (
                        <SelectItem key={item.itemValue} value={item.itemValue}>
                          {item.itemLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            {/* 三级类目 */}
            <div>
              <FieldLabel>三级类目</FieldLabel>
              <Controller
                name="categoryL3"
                control={form.control}
                render={({ field }) => (
                  <Select
                    value={toSelect(field.value)}
                    onValueChange={(v) => field.onChange(fromSelect(v))}
                    disabled={readonly || !watchCategoryL2}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={watchCategoryL2 ? '不选' : '请先选择二级类目'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>不选</SelectItem>
                      {categoryL3Options.map((item) => (
                        <SelectItem key={item.itemValue} value={item.itemValue}>
                          {item.itemLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            {/* 设备代号 */}
            <div>
              <FieldLabel>设备代号</FieldLabel>
              <Controller
                name="deviceCode"
                control={form.control}
                render={({ field }) => (
                  <Select
                    value={toSelect(field.value)}
                    onValueChange={(v) => field.onChange(fromSelect(v))}
                    disabled={readonly}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="可选" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>不使用</SelectItem>
                      {equipCodeOptions.map((item) => (
                        <SelectItem key={item.itemValue} value={item.itemValue}>
                          {item.itemLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          {/* 档号预览 */}
          <div className="mt-4 flex items-center gap-3 border-t border-dashed border-[var(--color-border-light)] pt-4">
            <span className="shrink-0 text-sm font-semibold text-slate-body">
              档号预览
            </span>
            <div
              className={cn(
                'flex flex-1 items-center gap-2.5 rounded-[10px] border px-4 py-3 transition-all',
                archiveNoPreview
                  ? 'border-primary bg-gradient-to-r from-[var(--color-bg-soft)] to-[var(--color-bg-lighter)]'
                  : 'border-dashed border-[var(--color-border-medium)] bg-[var(--color-bg-lighter)]'
              )}
            >
              {previewLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin text-primary" />
                  <span className="text-sm text-[var(--text-faint)]">
                    正在生成档号…
                  </span>
                </>
              ) : archiveNoPreview ? (
                <>
                  <FileCheck size={18} className="text-primary" />
                  <span className="font-mono text-lg font-bold tracking-wide text-primary-dark">
                    {archiveNoPreview}
                  </span>
                </>
              ) : (
                <>
                  <FileText size={18} className="text-[var(--text-faint)]" />
                  <span className="text-sm text-[var(--text-faint)]">
                    选择全宗号、年度、一级类目后自动生成
                  </span>
                </>
              )}
            </div>
          </div>
        </FormSection>

        {/* ── 第二区：案卷描述 ───────────────────────────────── */}
        <FormSection title="基本信息">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* 案卷题名（跨列） */}
            <div className="md:col-span-2 lg:col-span-3">
              <FieldLabel required>案卷题名</FieldLabel>
              <Input
                {...form.register('volumeTitle')}
                placeholder="请输入案卷题名（必填）"
                maxLength={200}
                disabled={readonly}
              />
              <ErrorText
                message={form.formState.errors.volumeTitle?.message}
              />
            </div>

            {/* 编制单位 */}
            <div className="md:col-span-2">
              <FieldLabel>编制单位</FieldLabel>
              <Input
                {...form.register('compileUnit')}
                placeholder="请输入编制单位"
                disabled={readonly}
              />
            </div>
          </div>
        </FormSection>

        {/* ── 期限与密级 ─────────────────────────────────────── */}
        <FormSection title="期限与密级">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">

            {/* 密级 */}
            <div>
              <FieldLabel>密级</FieldLabel>
              <Controller
                name="securityLevel"
                control={form.control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={readonly}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="请选择密级" />
                    </SelectTrigger>
                    <SelectContent>
                      {securityOptions.map((item) => (
                        <SelectItem key={item.itemValue} value={item.itemValue}>
                          {item.itemLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            {/* 保管期限 */}
            <div>
              <FieldLabel>保管期限</FieldLabel>
              <Controller
                name="retentionPeriod"
                control={form.control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={readonly}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="请选择保管期限" />
                    </SelectTrigger>
                    <SelectContent>
                      {retentionOptions.map((item) => (
                        <SelectItem key={item.itemValue} value={item.itemValue}>
                          {item.itemLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            {/* 件数 */}
            <div>
              <FieldLabel>件数</FieldLabel>
              <Controller
                name="copies"
                control={form.control}
                render={({ field }) => (
                  <NumberInput
                    value={field.value}
                    onChange={field.onChange}
                    min={1}
                    max={9999}
                    disabled={readonly}
                  />
                )}
              />
              <ErrorText message={form.formState.errors.copies?.message} />
            </div>

            {/* 页数 */}
            <div>
              <FieldLabel>页数</FieldLabel>
              <Controller
                name="totalPages"
                control={form.control}
                render={({ field }) => (
                  <NumberInput
                    value={field.value ?? 0}
                    onChange={field.onChange}
                    min={0}
                    max={99999}
                    disabled={readonly}
                  />
                )}
              />
            </div>
          </div>
        </FormSection>

        {/* ── 第三区：流程信息 ───────────────────────────────── */}
        <FormSection
          title="流程信息"
          collapsible
          defaultCollapsed
          collapsedHint={`已填 ${countFilled(form.watch(['compiler', 'compileDate', 'reviewer', 'archiveDate']))} 项`}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* 立卷人 */}
            <div>
              <FieldLabel>立卷人</FieldLabel>
              <Input
                {...form.register('compiler')}
                placeholder="请输入立卷人姓名"
                disabled={readonly}
              />
            </div>

            {/* 立卷日期 */}
            <div>
              <FieldLabel>立卷日期</FieldLabel>
              <Controller
                name="compileDate"
                control={form.control}
                render={({ field }) => (
                  <DateStringField
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="请选择立卷日期"
                    disabled={readonly}
                  />
                )}
              />
            </div>

            {/* 审核人 */}
            <div>
              <FieldLabel>审核人</FieldLabel>
              <Input
                {...form.register('reviewer')}
                placeholder="请输入审核人姓名"
                disabled={readonly}
              />
            </div>

            {/* 归档日期 */}
            <div>
              <FieldLabel>归档日期</FieldLabel>
              <Controller
                name="archiveDate"
                control={form.control}
                render={({ field }) => (
                  <DateStringField
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="请选择归档日期"
                    disabled={readonly}
                  />
                )}
              />
            </div>
          </div>
        </FormSection>

        {/* ── 第四区：备考 ───────────────────────────────────── */}
        <FormSection
          title="备考"
          collapsible
          defaultCollapsed
          collapsedHint={`已填 ${countFilled(form.watch(['remark', 'notes']))} 项`}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* 备考说明 */}
            <div className="md:col-span-2">
              <FieldLabel>备考说明</FieldLabel>
              <textarea
                {...form.register('remark')}
                rows={3}
                maxLength={500}
                placeholder="请输入备考说明（选填）"
                disabled={readonly}
                className={cn(
                  'w-full resize-y rounded-btn border border-[var(--color-border-light)] bg-[var(--color-bg-main)] px-3 py-2 text-sm text-[var(--color-slate-title)] placeholder:text-[var(--text-faint)] focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary disabled:cursor-not-allowed disabled:opacity-50'
                )}
              />
            </div>

            {/* 备注 */}
            <div className="md:col-span-2">
              <FieldLabel>备注</FieldLabel>
              <textarea
                {...form.register('notes')}
                rows={3}
                maxLength={500}
                placeholder="请输入备注（选填）"
                disabled={readonly}
                className={cn(
                  'w-full resize-y rounded-btn border border-[var(--color-border-light)] bg-[var(--color-bg-main)] px-3 py-2 text-sm text-[var(--color-slate-title)] placeholder:text-[var(--text-faint)] focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary disabled:cursor-not-allowed disabled:opacity-50'
                )}
              />
            </div>
          </div>
        </FormSection>
      </form>

      {showFiles && detail && (
        <div id="volume-files" className="mx-auto mt-4 max-w-[1100px] scroll-mt-16">
          <FormSection title="卷内文件" subtitle={`共 ${files.length} 件`}>
            {filesLoading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="animate-spin text-primary" size={22} />
              </div>
            ) : files.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-body">
                还没有卷内文件，点击下方「新建文件」开始录入
              </p>
            ) : (
              <ul className="divide-y divide-[var(--color-border-light)]">
                {files.map((f) => (
                  <li key={f.recordId} className="flex items-center gap-3 py-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      {f.seqNo}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetailFile(f)}
                      className="flex min-w-0 flex-1 items-center gap-1 text-left text-sm text-slate-title hover:text-primary"
                    >
                      <span className="truncate">{f.fileTitle}</span>
                      {f.originalPath && <Paperclip size={12} className="shrink-0 text-primary" />}
                    </button>
                    <Button
                      variant="link"
                      size="sm"
                      className="h-7 shrink-0 px-1.5"
                      onClick={() => {
                        setEditingFile(f)
                        setFileEditOpen(true)
                      }}
                    >
                      编辑
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setEditingFile(null)
                  setFileEditOpen(true)
                }}
              >
                <Plus size={16} />
                新建文件
              </Button>
              {files.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => navigate(`/file/list/${detail.recordId}?year=${detail.year}`)}
                >
                  <ListOrdered size={16} />
                  排序与管理
                </Button>
              )}
            </div>
          </FormSection>

          <FileEditDrawer
            open={fileEditOpen}
            onOpenChange={setFileEditOpen}
            volume={{ archiveNo: detail.archiveNo, volumeNo: detail.volumeNo, year: detail.year }}
            file={editingFile}
            nextSeqNo={files.length + 1}
            onSaved={() => queryClient.invalidateQueries({ queryKey: ['file', 'list'] })}
          />
          <FileDetailDrawer
            open={!!detailFile}
            onOpenChange={(v) => !v && setDetailFile(null)}
            target={detailFile}
          />
        </div>
      )}

      {/* ── 底部操作栏 ───────────────────────────────────────── */}
      <BottomActionBar
        className={cn(
          'md:sticky md:bottom-4 md:mx-auto md:mt-4 md:max-w-[1100px] md:rounded-card md:border md:px-6 md:py-4'
        )}
      >
        {/* 手机端：返回只显示图标，两个主按钮平分剩余宽度，文字不换行 */}
        <div className="flex items-center justify-end gap-2 md:gap-3">
          <Button
            variant="outline"
            className="shrink-0 max-md:w-11 max-md:px-0"
            aria-label="取消"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft size={16} className="md:mr-1.5" />
            <span className="hidden md:inline">取消</span>
          </Button>

          {!readonly && (
            <>
              <Button
                variant="outline"
                className="whitespace-nowrap border-primary text-primary hover:bg-[var(--color-bg-soft)] hover:text-primary-dark max-md:flex-1 max-md:px-2"
                loading={saveMutation.isPending}
                onClick={onSaveDraft}
              >
                <FolderCheck size={16} className="mr-1.5 max-[374px]:hidden" />
                保存草稿
              </Button>
              <Button
                loading={submitMutation.isPending}
                onClick={onSubmitForReview}
                className="whitespace-nowrap bg-gradient-to-r from-primary to-primary-dark hover:opacity-90 max-md:flex-1 max-md:px-2"
              >
                提交审核
                <ArrowRight size={16} className="ml-1.5 max-[374px]:hidden" />
              </Button>
            </>
          )}
        </div>
      </BottomActionBar>
    </div>
  )
}
