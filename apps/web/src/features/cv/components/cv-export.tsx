'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingButton } from '@/components/ui/loading-button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { trackEvent } from '@/lib/analytics';
import { errorMessage } from '@/lib/api/errors';
import {
  exportCv,
  exportCvMarkdown,
  getListCvTemplatesQueryKey,
  getReadCvSettingsQueryKey,
  useListCvTemplates,
  useUpdateCvSettings
} from '@/lib/api/generated/endpoints/cv/cv';
import type { CVMarkdownOut, CVTemplateOut } from '@/lib/api/generated/models';
import { docxFilename, downloadBlob, downloadUrl, pdfFilename } from '@/lib/download';

interface Preview {
  url: string;
  templateId: string;
  filename: string;
}

const BASIC_TEMPLATE: CVTemplateOut = {
  id: 'basic',
  name: 'Basic',
  description:
    'One column, standard headings, at most 2 pages. Reads well in the applicant tracking systems used in the US, UK, Canada and Australia.',
  selected: true
};

type ExportFormat = 'pdf' | 'word' | 'markdown';

const EXPORT_FORMATS: readonly ExportFormat[] = ['pdf', 'markdown', 'word'];

const parseFormat = (value: string | null | undefined): ExportFormat =>
  EXPORT_FORMATS.find((format) => format === value) ?? 'pdf';

export function CvExport() {
  const groupId = useId();
  const queryClient = useQueryClient();
  const templates = useListCvTemplates();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [markdown, setMarkdown] = useState<CVMarkdownOut | null>(null);
  const formatParam = useSearchParams()?.get('format') ?? null;
  const [format, setFormat] = useState<ExportFormat>(() => parseFormat(formatParam));
  const [seenFormatParam, setSeenFormatParam] = useState(formatParam);
  if (formatParam !== seenFormatParam) {
    setSeenFormatParam(formatParam);
    setFormat(parseFormat(formatParam));
  }
  const [draft, setDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const previewUrlRef = useRef<string | null>(null);
  const latestRequestRef = useRef(0);
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const options = templates.data ?? (templates.isError ? [BASIC_TEMPLATE] : []);
  const defaultOption = options.find((template) => template.selected) ?? options[0];
  const defaultId = defaultOption?.id ?? BASIC_TEMPLATE.id;
  const pickedOption = options.find((template) => template.id === pickedId);
  const selectedId = pickedOption?.id ?? defaultId;
  const selectedOption = options.find((template) => template.id === selectedId);

  const generate = useMutation({
    mutationFn: (templateId: string) => exportCv({ template: templateId }),
    onError: (error) => toast.error(errorMessage(error, 'Could not generate the CV'))
  });

  const generateWord = useMutation({
    mutationFn: () => exportCv({ format: 'docx' }),
    onSuccess: (blob) => {
      downloadBlob(blob, docxFilename(blob));
      trackEvent('cv_download', { format: 'docx', source: 'export' });
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not generate the Word file'))
  });

  const generateMarkdown = useMutation({
    mutationFn: () => exportCvMarkdown(),
    onSuccess: (result) => {
      setCopied(false);
      setMarkdown(result);
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not generate the Markdown'))
  });

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const syncTargetRef = useRef<HTMLElement | null>(null);

  const syncScroll = (source: HTMLElement, target: HTMLElement | null) => {
    if (!target) return;
    if (syncTargetRef.current === source) {
      syncTargetRef.current = null;
      return;
    }
    const sourceRange = source.scrollHeight - source.clientHeight;
    const targetRange = target.scrollHeight - target.clientHeight;
    const nextTop = sourceRange > 0 ? (source.scrollTop / sourceRange) * targetRange : 0;
    if (Math.abs(target.scrollTop - nextTop) < 1) return;
    syncTargetRef.current = target;
    target.scrollTop = nextTop;
  };

  const markdownText = draft ?? markdown?.content ?? '';
  const markdownEdited = draft !== null && draft !== markdown?.content;
  useUnsavedChanges(markdownEdited);

  const copyMarkdown = async () => {
    if (!markdown) return;
    try {
      await navigator.clipboard.writeText(markdownText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy the Markdown');
    }
  };

  const downloadMarkdown = () => {
    if (!markdown) return;
    const blob = new Blob([markdownText], {
      type: 'text/markdown;charset=utf-8'
    });
    downloadBlob(blob, markdown.filename);
    trackEvent('cv_download', { format: 'md', source: 'export' });
  };

  const setDefault = useUpdateCvSettings({
    mutation: {
      onSuccess: async (_settings, variables) => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getListCvTemplatesQueryKey()
          }),
          queryClient.invalidateQueries({
            queryKey: getReadCvSettingsQueryKey()
          })
        ]);
        const name = options.find((template) => template.id === variables.data.template_id)?.name;
        toast.success(`${name ?? 'The template'} is now your default template`);
      },
      onError: (error) => toast.error(errorMessage(error, 'Could not save the default template'))
    }
  });

  const buildPreview = async (templateId: string): Promise<Preview | null> => {
    const requestId = ++latestRequestRef.current;
    try {
      const blob = await generate.mutateAsync(templateId);
      if (requestId !== latestRequestRef.current) return null;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const next = {
        url: URL.createObjectURL(blob),
        templateId,
        filename: pdfFilename(blob)
      };
      previewUrlRef.current = next.url;
      setPreview(next);
      return next;
    } catch {
      return null;
    }
  };

  const pickTemplate = (value: string) => {
    setPickedId(value);
    if (preview && preview.templateId !== value) void buildPreview(value);
  };

  const download = async (templateId: string) => {
    const current = preview?.templateId === templateId ? preview : await buildPreview(templateId);
    if (!current) return;
    downloadUrl(current.url, current.filename);
    trackEvent('cv_download', {
      format: 'pdf',
      source: 'export',
      template: templateId
    });
  };

  const markdownRequestedRef = useRef(false);
  useEffect(() => {
    if (format !== 'markdown') {
      markdownRequestedRef.current = false;
      return;
    }
    if (markdownRequestedRef.current) return;
    markdownRequestedRef.current = true;
    generateMarkdown.mutate();
  });

  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (templates.isPending || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void buildPreview(selectedId);
  });

  if (templates.isPending) {
    return (
      <div className='grid gap-4 lg:grid-cols-[22rem_1fr]' role='status' aria-label='Loading'>
        <Skeleton className='h-72 rounded-xl' />
        <Skeleton className='h-[70svh] rounded-xl' />
      </div>
    );
  }

  return (
    <div className='flex flex-col gap-4'>
      <Tabs value={format} className='gap-4'>
        <TabsContent value='pdf'>
          <div className='grid items-start gap-4 lg:grid-cols-[22rem_1fr]'>
            <div className='flex flex-col gap-4'>
              <Card>
                <CardHeader>
                  <CardTitle>Template</CardTitle>
                  <CardDescription>
                    Each template lays out the same CV differently. Only the PDF uses them.
                  </CardDescription>
                </CardHeader>
                <CardContent className='flex flex-col gap-4'>
                  <RadioGroup
                    aria-label='Template'
                    value={selectedId}
                    onValueChange={(value) => pickTemplate(String(value))}
                  >
                    {options.map((template) => (
                      <label
                        key={template.id}
                        htmlFor={`${groupId}-${template.id}`}
                        className='has-data-checked:border-primary has-data-checked:bg-primary/5 flex cursor-pointer items-start gap-3 rounded-lg border p-3'
                      >
                        <RadioGroupItem
                          id={`${groupId}-${template.id}`}
                          value={template.id}
                          className='mt-0.5'
                        />
                        <span className='flex min-w-0 flex-col gap-0.5'>
                          <span className='flex flex-wrap items-center gap-2 text-sm font-medium'>
                            {template.name}
                            {template.id === defaultId && (
                              <Badge variant='secondary'>Default</Badge>
                            )}
                          </span>
                          <span className='text-muted-foreground text-xs'>
                            {template.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </RadioGroup>
                  {templates.isError && (
                    <Alert variant='destructive'>
                      <Icons.alertCircle />
                      <AlertTitle>Could not load the other templates</AlertTitle>
                      <AlertDescription>
                        <p>{errorMessage(templates.error)}</p>
                        <p>The Basic CV can still be downloaded.</p>
                        <div className='mt-3'>
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() => void templates.refetch()}
                          >
                            <Icons.refresh />
                            Try again
                          </Button>
                        </div>
                      </AlertDescription>
                    </Alert>
                  )}
                  <div className='flex flex-wrap gap-2'>
                    <LoadingButton
                      className='flex-1'
                      loading={generate.isPending}
                      onClick={() => void download(selectedId)}
                    >
                      <Icons.download />
                      Download PDF
                    </LoadingButton>
                    {!templates.isError && selectedId !== defaultId && (
                      <LoadingButton
                        variant='outline'
                        aria-label={`Set ${selectedOption?.name ?? 'this template'} as default`}
                        loading={setDefault.isPending}
                        onClick={() =>
                          setDefault.mutate({
                            data: { template_id: selectedId }
                          })
                        }
                      >
                        <Icons.check />
                        Set as default
                      </LoadingButton>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className='min-w-0'>
              <CardContent>
                {preview ? (
                  <div className='flex flex-col gap-2'>
                    <div className='relative'>
                      <object
                        data={preview.url}
                        type='application/pdf'
                        aria-label='CV preview'
                        className='bg-muted h-[70svh] w-full rounded-lg border'
                      >
                        <p className='text-muted-foreground p-4 text-sm'>
                          This browser cannot show PDFs inline. Use the link below or download the
                          file.
                        </p>
                      </object>
                      {generate.isPending && (
                        <div
                          role='status'
                          aria-label='Generating preview'
                          className='bg-background/70 absolute inset-0 flex items-center justify-center rounded-lg'
                        >
                          <Spinner className='size-6' />
                        </div>
                      )}
                    </div>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <a
                        href={preview.url}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='text-primary text-sm underline-offset-4 hover:underline'
                      >
                        Preview not showing? Open the PDF in a new tab
                      </a>
                      <LoadingButton
                        size='sm'
                        variant='outline'
                        loading={generate.isPending}
                        onClick={() => void buildPreview(selectedId)}
                      >
                        <Icons.refresh />
                        Refresh preview
                      </LoadingButton>
                    </div>
                  </div>
                ) : !generate.isError ? (
                  <Skeleton
                    role='status'
                    aria-label='Generating preview'
                    className='h-[70svh] w-full rounded-lg'
                  />
                ) : (
                  <div className='text-muted-foreground flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center text-sm'>
                    <Icons.fileTypePdf className='size-8' />
                    Your CV preview will appear here.
                    <Button onClick={() => void buildPreview(selectedId)}>
                      <Icons.eye />
                      Generate preview
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value='word'>
          <Card className='max-w-xl'>
            <CardHeader>
              <CardTitle>Editable Word file</CardTitle>
              <CardDescription>
                The same CV as a .docx you can open in Word or Google Docs and adjust on your
                computer. It does not use a template.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LoadingButton loading={generateWord.isPending} onClick={() => generateWord.mutate()}>
                <Icons.download />
                Download Word
              </LoadingButton>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value='markdown' className='flex flex-col gap-4'>
          {markdown && (
            <div className='flex flex-wrap items-center justify-between gap-2'>
              {markdownEdited && (
                <span className='text-muted-foreground text-xs'>Edited, not saved</span>
              )}
              <div className='ml-auto flex gap-2'>
                <Button size='sm' onClick={downloadMarkdown}>
                  <Icons.download />
                  Download .md
                </Button>
              </div>
            </div>
          )}
          {markdown ? (
            <div className='grid gap-4 lg:grid-cols-2'>
              <Card className='relative min-w-0 overflow-hidden py-0'>
                <Textarea
                  ref={editorRef}
                  aria-label='Markdown editor'
                  onScroll={(event) => syncScroll(event.currentTarget, previewRef.current)}
                  spellCheck={false}
                  value={markdownText}
                  onChange={(event) => setDraft(event.target.value)}
                  className='field-sizing-fixed h-[40svh] lg:h-[70svh] resize-none border-0 p-8 font-mono text-xs focus-visible:ring-0'
                />
                <div className='absolute top-2 right-4 flex gap-1'>
                  {markdownEdited && (
                    <Button
                      size='icon-sm'
                      variant='ghost'
                      aria-label='Restore'
                      title='Restore'
                      onClick={() => setDraft(null)}
                    >
                      <Icons.refresh />
                    </Button>
                  )}
                  <Button
                    size='icon-sm'
                    variant='ghost'
                    aria-label={copied ? 'Copied' : 'Copy'}
                    title={copied ? 'Copied' : 'Copy'}
                    onClick={() => void copyMarkdown()}
                  >
                    {copied ? <Icons.check /> : <Icons.copy />}
                  </Button>
                </div>
              </Card>
              <div
                ref={previewRef}
                aria-label='Markdown preview'
                onScroll={(event) => syncScroll(event.currentTarget, editorRef.current)}
                className='prose prose-sm dark:prose-invert h-[40svh] lg:h-[70svh] min-w-0 max-w-none overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden p-8'
              >
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdownText}</ReactMarkdown>
              </div>
            </div>
          ) : generateMarkdown.isError ? (
            <div className='text-muted-foreground flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center text-sm'>
              <Icons.fileTypeMd className='size-8' />
              Could not load the Markdown.
              <Button onClick={() => generateMarkdown.mutate()}>
                <Icons.refresh />
                Try again
              </Button>
            </div>
          ) : (
            <Skeleton
              role='status'
              aria-label='Generating Markdown'
              className='h-[40svh] lg:h-[70svh] w-full rounded-lg'
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
