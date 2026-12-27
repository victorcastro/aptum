import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });

export function renderWithQuery(ui: React.ReactElement, searchParams = '') {
  const queryClient = createQueryClient();
  return {
    queryClient,
    ...render(
      <NuqsTestingAdapter searchParams={searchParams} hasMemory>
        <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
      </NuqsTestingAdapter>
    )
  };
}
