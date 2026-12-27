import { screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { describe, expect, it } from 'vitest';

import type { CurrentUserRead } from '@/lib/api/generated/models';
import { moderatorFixture, userFixture } from '@/test/fixtures';
import { json } from '@/test/http';
import { renderWithQuery } from '@/test/render';
import { acme, asUser, globex } from '../test/catalog';
import { CatalogView } from './catalog-view';

function renderCatalog(user: CurrentUserRead) {
  asUser(user);
  renderWithQuery(
    <NuqsTestingAdapter>
      <CatalogView />
    </NuqsTestingAdapter>
  );
}

describe('CatalogView', () => {
  it('shows a moderator every catalog tab', async () => {
    renderCatalog(moderatorFixture);
    expect(await screen.findByRole('tab', { name: 'Companies' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Skills' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Industries' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Degrees' })).toBeTruthy();
  });

  it('hides the Degrees tab without degree:manage', async () => {
    renderCatalog({ ...userFixture, permissions: ['industry:manage'] });
    await screen.findByRole('tab', { name: 'Industries' });
    expect(screen.queryByRole('tab', { name: 'Degrees' })).toBeNull();
  });

  it('lists the companies before anything is typed', async () => {
    asUser(moderatorFixture, { 'GET /api/proxy/companies': () => json([acme, globex]) });
    renderWithQuery(
      <NuqsTestingAdapter>
        <CatalogView />
      </NuqsTestingAdapter>
    );
    expect(await screen.findByText('Acme')).toBeTruthy();
    expect(screen.getByText('Globex')).toBeTruthy();
  });

  it('shows only the tabs the permissions allow', async () => {
    renderCatalog({ ...userFixture, permissions: ['industry:manage'] });
    expect(await screen.findByRole('tab', { name: 'Industries' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Companies' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Skills' })).toBeNull();
  });
});
