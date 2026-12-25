import Link from 'next/link';

import { Icons } from '@/components/icons';
import { RichText } from '@/components/rich-text';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SKILLS_PATH } from '@/config/nav-config';
import type {
  ATSReport,
  CVWarningOut,
  FidelityIssueOut,
  KeywordCoverageOut
} from '@/lib/api/generated/models';
import { EXPERIENCE_AREA_LABELS } from '@/lib/labels';
import { groupWarnings, warningLink, type WarningGroup } from '../lib/warnings';

const MAX_PAGES = 2;

function areaLabel(area: string): string {
  return area in EXPERIENCE_AREA_LABELS
    ? EXPERIENCE_AREA_LABELS[area as keyof typeof EXPERIENCE_AREA_LABELS]
    : area;
}

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function SummaryCards({ report }: { report: ATSReport }) {
  const years = report.years_of_experience;
  const areas = Object.entries(years.by_area);
  const coverage = report.keyword_coverage?.coverage;

  return (
    <div className='grid gap-4 sm:grid-cols-3'>
      <Card>
        <CardHeader>
          <CardDescription>Pages</CardDescription>
          <CardTitle className='text-2xl tabular-nums'>{report.page_count}</CardTitle>
        </CardHeader>
        <CardContent className='text-muted-foreground text-sm'>
          {report.page_count > MAX_PAGES ? `Over the ${MAX_PAGES}-page limit` : `Max ${MAX_PAGES}`}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>Years of experience</CardDescription>
          <CardTitle className='text-2xl tabular-nums'>{years.total}</CardTitle>
        </CardHeader>
        <CardContent>
          {areas.length > 0 ? (
            <ul className='text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-sm'>
              {areas.map(([area, count]) => (
                <li key={area}>
                  {areaLabel(area)}: <span className='tabular-nums'>{count}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className='text-muted-foreground text-sm'>Set an area on your experiences.</p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>Keyword coverage</CardDescription>
          <CardTitle className='text-2xl tabular-nums'>
            {coverage == null ? '—' : `${Math.round(coverage * 100)}%`}
          </CardTitle>
        </CardHeader>
        <CardContent className='text-muted-foreground text-sm'>
          {report.keyword_coverage
            ? `${report.keyword_coverage.present_in_cv.length} of ${report.keyword_coverage.offer_keywords.length} offer keywords`
            : 'Paste a job description to measure it.'}
        </CardContent>
      </Card>
    </div>
  );
}

function Chips({
  title,
  words,
  variant,
  description
}: {
  title: string;
  words: string[];
  variant: 'secondary' | 'destructive' | 'outline';
  description?: string;
}) {
  return (
    <section className='flex flex-col gap-2'>
      <h4 className='text-sm font-medium'>
        {title} <span className='text-muted-foreground tabular-nums'>({words.length})</span>
      </h4>
      {description && <p className='text-muted-foreground text-sm'>{description}</p>}
      {words.length > 0 ? (
        <ul className='flex flex-wrap gap-1.5'>
          {words.map((word) => (
            <li key={word}>
              <Badge variant={variant}>{word}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className='text-muted-foreground text-sm'>None.</p>
      )}
    </section>
  );
}

function KeywordCoverage({ coverage }: { coverage: KeywordCoverageOut }) {
  const inProfile = new Set(coverage.supported_by_profile);
  const missing = coverage.missing.filter((word) => !inProfile.has(word));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Keyword coverage</CardTitle>
        <CardDescription>
          Keywords from the job description and whether your CV mentions them. Nothing is added to
          your saved CV for you: add a skill only if you really have it.
        </CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-5'>
        <Chips title='In this CV' words={coverage.present_in_cv} variant='secondary' />
        <Chips
          title='In your saved CV but not in this one'
          words={coverage.supported_by_profile}
          variant='outline'
          description='Mention them in an experience, or move the skill up in your list so it gets printed.'
        />
        <Chips title='Missing' words={missing} variant='destructive' />
        {coverage.suggestions.length > 0 && (
          <section className='flex flex-col gap-2'>
            <h4 className='text-sm font-medium'>Suggestions</h4>
            <ul className='text-muted-foreground list-disc pl-5 text-sm'>
              {coverage.suggestions.map((suggestion) => (
                <li key={suggestion}>{suggestion}</li>
              ))}
            </ul>
          </section>
        )}
        <div>
          <Link href={SKILLS_PATH} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            <Icons.skills />
            Edit your skills
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

function SkillLines({ report }: { report: ATSReport }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Skills in this CV</CardTitle>
        <CardDescription>One line per category, in your priority order.</CardDescription>
      </CardHeader>
      <CardContent>
        {report.skills.length > 0 ? (
          <dl className='flex flex-col gap-2 text-sm'>
            {report.skills.map((line) => (
              <div key={line.category} className='flex flex-col gap-0.5 sm:flex-row sm:gap-2'>
                <dt className='font-medium sm:w-36 sm:shrink-0'>{line.category}</dt>
                <dd className='text-muted-foreground'>{line.names.join(', ')}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className='text-muted-foreground text-sm'>
            No skills printed.{' '}
            <Link href={SKILLS_PATH} className='text-primary underline-offset-4 hover:underline'>
              Add your skills
            </Link>
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function WarningItem({ warning, showMessage }: { warning: CVWarningOut; showMessage: boolean }) {
  const link = warningLink(warning);
  return (
    <li className='flex flex-col gap-1 border-t pt-3 first:border-t-0 first:pt-0'>
      {warning.item && <p className='text-sm font-medium'>{warning.item}</p>}
      {(showMessage || !warning.text) && <p className='text-sm'>{warning.message}</p>}
      {warning.text && (
        <blockquote className='text-muted-foreground border-l-2 pl-3 text-sm'>
          <RichText text={warning.text} />
        </blockquote>
      )}
      {warning.suggestion && <p className='text-muted-foreground text-sm'>{warning.suggestion}</p>}
      {link && (
        <Link
          href={link.href}
          className='text-primary w-fit text-sm underline-offset-4 hover:underline'
        >
          {link.label}
        </Link>
      )}
    </li>
  );
}

function WarningGroupCard({ group }: { group: WarningGroup }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          {group.label?.title ?? 'Other notes'}
          <Badge variant='secondary'>{group.warnings.length}</Badge>
        </CardTitle>
        {group.label && <CardDescription>{group.label.hint}</CardDescription>}
      </CardHeader>
      <CardContent>
        <ul className='flex flex-col gap-3'>
          {group.warnings.map((warning, index) => (
            <WarningItem key={index} warning={warning} showMessage={group.label === null} />
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function Warnings({ warnings }: { warnings: CVWarningOut[] }) {
  const groups = groupWarnings(warnings);
  return (
    <section aria-labelledby='ats-warnings' className='flex flex-col gap-4'>
      <h3 id='ats-warnings' className='text-lg font-semibold'>
        Warnings{' '}
        <span className='text-muted-foreground text-base font-normal'>
          {plural(warnings.length, 'item')}
        </span>
      </h3>
      {groups.length === 0 ? (
        <Alert>
          <Icons.circleCheck />
          <AlertTitle>No warnings</AlertTitle>
          <AlertDescription>Your CV passes every check Aptum runs.</AlertDescription>
        </Alert>
      ) : (
        groups.map((group) => <WarningGroupCard key={group.code} group={group} />)
      )}
    </section>
  );
}

function FidelityIssues({ issues }: { issues: FidelityIssueOut[] }) {
  if (issues.length === 0) return null;
  return (
    <Alert>
      <Icons.warning />
      <AlertTitle>Needs review ({issues.length})</AlertTitle>
      <AlertDescription>
        <p>
          These facts in the CV could not be matched to your saved CV. Check them before sending.
        </p>
        <ul className='mt-2 flex flex-col gap-2'>
          {issues.map((issue, index) => (
            <li key={index} className='flex flex-col gap-0.5'>
              <span className='flex flex-wrap items-center gap-2'>
                <Badge variant='outline'>{issue.kind}</Badge>
                <span className='text-foreground font-medium'>{issue.value}</span>
                <span className='text-muted-foreground text-xs'>{issue.location}</span>
              </span>
              <span>{issue.message}</span>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

export function AtsReport({ report }: { report: ATSReport }) {
  return (
    <div className='flex flex-col gap-4'>
      <SummaryCards report={report} />
      <FidelityIssues issues={report.fidelity_issues} />
      {report.keyword_coverage && <KeywordCoverage coverage={report.keyword_coverage} />}
      <SkillLines report={report} />
      <Warnings warnings={report.warnings} />
    </div>
  );
}
