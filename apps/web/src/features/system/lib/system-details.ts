import type { SystemInfoRead } from '@/lib/api/generated/models';
import { formatBytes, formatDate } from '@/lib/format';

export interface SystemSection {
  title: string;
  description: string;
  details: { label: string; value: string }[];
}

interface WebDetails {
  address: string;
  publicVersion: string;
  webVersion: string;
}

const UNKNOWN = 'Not available';

const dateTime = (value: string) =>
  formatDate(value, {
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short'
  });

export function usedPercent({ total_bytes, used_bytes }: NonNullable<SystemInfoRead['storage']>) {
  return total_bytes > 0 ? Math.round((used_bytes / total_bytes) * 100) : 0;
}

export function systemSections(info: SystemInfoRead, web: WebDetails): SystemSection[] {
  const { server, storage, database } = info;
  return [
    {
      title: 'Installation',
      description: 'What tells this Aptum apart from others.',
      details: [
        { label: 'Name', value: info.installation_name ?? UNKNOWN },
        { label: 'Address', value: web.address },
        { label: 'Installed', value: info.installed_at ? dateTime(info.installed_at) : UNKNOWN },
        { label: 'Aptum version', value: web.publicVersion },
        { label: 'Web version', value: web.webVersion },
        { label: 'API version', value: info.api_version }
      ]
    },
    {
      title: 'Storage',
      description: 'The disk that holds the data volume of Aptum.',
      details: storage
        ? [
            { label: 'Available', value: formatBytes(storage.free_bytes) },
            {
              label: 'Used',
              value: `${formatBytes(storage.used_bytes)} (${usedPercent(storage)}%)`
            },
            { label: 'Total', value: formatBytes(storage.total_bytes) },
            { label: 'Data directory', value: storage.path }
          ]
        : [{ label: 'Disk', value: UNKNOWN }]
    },
    {
      title: 'Server',
      description: 'Where Aptum runs. In Docker, the hostname changes with every update.',
      details: [
        { label: 'Hostname', value: server.hostname },
        { label: 'Operating system', value: server.operating_system },
        { label: 'Kernel', value: `${server.kernel} (${server.architecture})` },
        { label: 'CPU cores', value: server.cpu_count?.toString() ?? UNKNOWN },
        {
          label: 'Memory',
          value: server.memory_bytes === null ? UNKNOWN : formatBytes(server.memory_bytes)
        },
        { label: 'Python', value: server.python_version },
        { label: 'Environment', value: server.environment },
        { label: 'Running since', value: dateTime(server.started_at) }
      ]
    },
    {
      title: 'Database',
      description: 'The PostgreSQL server that keeps the CVs and accounts.',
      details: [
        { label: 'Host', value: `${database.host}:${database.port}` },
        { label: 'Name', value: database.name },
        { label: 'Size', value: formatBytes(database.size_bytes) },
        { label: 'PostgreSQL', value: database.postgres_version },
        { label: 'pgvector', value: database.vector_version ?? UNKNOWN },
        { label: 'Migration', value: database.migration ?? UNKNOWN }
      ]
    }
  ];
}

export function systemDetailsText(sections: SystemSection[]): string {
  return sections
    .map(({ title, details }) =>
      [title, ...details.map(({ label, value }) => `- ${label}: ${value}`)].join('\n')
    )
    .join('\n\n');
}
