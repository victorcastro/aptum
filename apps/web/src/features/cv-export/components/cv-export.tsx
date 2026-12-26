'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { useEffect, useId, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { toast } from 'sonner';

import { Icons, type Icon } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingButton } from '@/components/ui/loading-button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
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
} from '@/lib/api/generated/endpoints/cv-export/cv-export';
import type { CVMarkdownOut, CVTemplateOut } from '@/lib/api/generated/models';
import { docxFilename, downloadBlob, downloadUrl, pdfFilename } from '@/lib/download';
import { cn } from '@/lib/utils';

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

const FORMATS: readonly { id: ExportFormat; name: string; use: string; icon: Icon }[] = [
  { id: 'pdf', name: 'PDF', use: 'To send it or apply for a job.', icon: Icons.fileTypePdf },
  { id: 'word', name: 'Word', use: 'To edit it on your computer.', icon: Icons.fileTypeDoc },
  {
    id: 'markdown',
    name: 'Markdown',
    use: 'Plain text, for example for an AI assistant.',
    icon: Icons.fileTypeMd
  }
];

const formatParser = parseAsStringLiteral(FORMATS.map((format) => format.id)).withDefault('pdf');

function OptionCard({
  id,
  value,
  title,
  description
}: {
  id: string;
  value: string;
  title: React.ReactNode;
  description: string;
}) {
  return (
    <label
      htmlFor={id}
      className='has-data-checked:border-primary has-data-checked:bg-primary/5 flex cursor-pointer items-start gap-3 rounded-lg border p-3'
    >
      <RadioGroupItem id={id} value={value} className='mt-0.5' />
      <span className='flex min-w-0 flex-col gap-0.5'>
        <span className='flex flex-wrap items-center gap-2 text-sm font-medium'>{title}</span>
        <span className='text-muted-foreground text-xs'>{description}</span>
      </span>
    </label>
  );
}

export function CvExport() {
  const groupId = useId();
  const queryClient = useQueryClient();
  const templates = useListCvTemplates();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [markdown, setMarkdown] = useState<CVMarkdownOut | null>(null);
  const [format, setFormat] = useQueryState('format', formatParser);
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
    if (format !== 'pdf' || templates.isPending || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void buildPreview(selectedId);
  });

  const templateSection = (
    <Card>
      <CardHeader>
        <CardTitle>Template</CardTitle>
        <CardDescription>Each one lays out the same CV differently.</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {templates.isPending ? (
          <Skeleton role='status' aria-label='Loading templates' className='h-32 rounded-lg' />
        ) : (
          <RadioGroup
            aria-label='Template'
            value={selectedId}
            onValueChange={(value) => pickTemplate(String(value))}
          >
            {options.map((template) => (
              <OptionCard
                key={template.id}
                id={`${groupId}-${template.id}`}
                value={template.id}
                title={
                  <>
                    {template.name}
                    {template.id === defaultId && <Badge variant='secondary'>Default</Badge>}
                  </>
                }
                description={template.description}
              />
            ))}
          </RadioGroup>
        )}
        {templates.isError && (
          <Alert variant='destructive'>
            <Icons.alertCircle />
            <AlertTitle>Could not load the other templates</AlertTitle>
            <AlertDescription>
              <p>{errorMessage(templates.error)}</p>
              <p>The Basic CV can still be downloaded.</p>
              <div className='mt-3'>
                <Button size='sm' variant='outline' onClick={() => void templates.refetch()}>
                  <Icons.refresh />
                  Try again
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}
        {templates.data && selectedId !== defaultId && (
          <LoadingButton
            variant='outline'
            aria-label={`Set ${selectedOption?.name ?? 'this template'} as default`}
            loading={setDefault.isPending}
            onClick={() => setDefault.mutate({ data: { template_id: selectedId } })}
          >
            <Icons.check />
            Set as default
          </LoadingButton>
        )}
      </CardContent>
    </Card>
  );

  const downloadButton = {
    pdf: (
      <LoadingButton
        size='lg'
        disabled={templates.isPending}
        loading={generate.isPending}
        onClick={() => void download(selectedId)}
      >
        <Icons.download />
        Download PDF
      </LoadingButton>
    ),
    word: (
      <LoadingButton
        size='lg'
        loading={generateWord.isPending}
        onClick={() => generateWord.mutate()}
      >
        <Icons.download />
        Download Word
      </LoadingButton>
    ),
    markdown: (
      <Button size='lg' disabled={!markdown} onClick={downloadMarkdown}>
        <Icons.download />
        Download Markdown
      </Button>
    )
  }[format];

  const pdfPreview = preview ? (
    <Card className='min-w-0'>
      <CardContent className='flex flex-col gap-2'>
        <div className='relative hidden md:block'>
          <object
            data={preview.url}
            type='application/pdf'
            aria-label='CV preview'
            className='bg-muted h-[75svh] w-full rounded-lg border'
          >
            <p className='text-muted-foreground p-4 text-sm'>
              This browser cannot show PDFs inline. Use the link below or download the file.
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
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'max-md:w-full')}
          >
            <Icons.eye />
            Open preview in a new tab
          </a>
          <LoadingButton
            size='sm'
            variant='ghost'
            className='max-md:hidden'
            loading={generate.isPending}
            onClick={() => void buildPreview(selectedId)}
          >
            <Icons.refresh />
            Refresh preview
          </LoadingButton>
        </div>
      </CardContent>
    </Card>
  ) : !generate.isError ? (
    <Skeleton
      role='status'
      aria-label='Generating preview'
      className='h-24 w-full rounded-xl md:h-[75svh]'
    />
  ) : (
    <div className='text-muted-foreground flex h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-center text-sm'>
      <Icons.fileTypePdf className='size-8' />
      Your CV preview will appear here.
      <Button onClick={() => void buildPreview(selectedId)}>
        <Icons.eye />
        Generate preview
      </Button>
    </div>
  );

  const wordPreview = (
    <div className='text-muted-foreground flex min-h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm md:min-h-[50svh]'>
      <Icons.fileTypeDoc className='size-8' />
      <p className='text-foreground font-medium'>Word files have no preview here</p>
      <p className='max-w-md'>
        You get this same CV as a .docx file, without a template. Open it in Word or Google Docs to
        change anything you want.
      </p>
    </div>
  );

  const markdownPreview = markdown ? (
    <div className='grid gap-4 xl:grid-cols-2'>
      <Card className='relative min-w-0 overflow-hidden py-0'>
        <Textarea
          ref={editorRef}
          aria-label='Markdown editor'
          onScroll={(event) => syncScroll(event.currentTarget, previewRef.current)}
          spellCheck={false}
          value={markdownText}
          onChange={(event) => setDraft(event.target.value)}
          className='field-sizing-fixed h-[40svh] xl:h-[75svh] resize-none border-0 p-8 font-mono text-xs focus-visible:ring-0'
        />
        <div className='absolute top-2 right-4 flex items-center gap-1'>
          {markdownEdited && (
            <span className='text-muted-foreground text-xs'>Edited, not saved</span>
          )}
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
        className='prose prose-sm dark:prose-invert h-[40svh] xl:h-[75svh] min-w-0 max-w-none overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden p-8'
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
      className='h-[40svh] xl:h-[75svh] w-full rounded-lg'
    />
  );

  return (
    <div className='grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]'>
      <div className='flex flex-col gap-4 lg:sticky lg:top-18'>
        <Card>
          <CardHeader>
            <CardTitle>Format</CardTitle>
          </CardHeader>
          <CardContent>
            <RadioGroup
              aria-label='Format'
              value={format}
              onValueChange={(value) => void setFormat(value as ExportFormat)}
            >
              {FORMATS.map(({ id, name, use, icon: FormatIcon }) => (
                <OptionCard
                  key={id}
                  id={`${groupId}-format-${id}`}
                  value={id}
                  title={
                    <>
                      <FormatIcon aria-hidden className='size-4' />
                      {name}
                      {id === 'pdf' && <Badge variant='secondary'>Recommended</Badge>}
                    </>
                  }
                  description={use}
                />
              ))}
            </RadioGroup>
          </CardContent>
        </Card>
        {format === 'pdf' && templateSection}
        {downloadButton}
      </div>
      <section aria-label='Preview' className='min-w-0'>
        {{ pdf: pdfPreview, word: wordPreview, markdown: markdownPreview }[format]}
      </section>
    </div>
  );
}
