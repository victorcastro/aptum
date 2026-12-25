# Changelog

## [0.3.0] - 2026-12-25

- **Check for updates:** administrators can look for a new version at any time, from the account menu.
- **Update notice:** it appears within about an hour of a release. Before, it could take a day.

## [0.2.0] - 2026-12-25

- **Back up your data:** in Settings, download a file with the profiles you choose and their whole CVs. It does not include your password or your login email.
- **Restore it:** open that file in the same Aptum or in another one. For each profile, choose to add it, replace one you have or leave it out. Nothing changes until you confirm.

## [0.1.6] - 2026-12-25

- **Dokploy template:** it offers a new version only when its image is ready to download. Before, an installation made just after a release could fail. The template has a new address, which is in the [README](README.md#on-a-server-with-dokploy).

## [0.1.5] - 2026-12-25

- **Logo:** the letters CV are always white, also on dark backgrounds. Before, they showed the color behind the icon.
- **Releases:** the process that publishes a new version is simpler.

## [0.1.4] - 2026-12-25

- **Releases:** every new version passes all the checks again before its image is published. Nothing changes in the app.

## [0.1.3] - 2026-12-25

- **New logo:** Aptum has its own icon, a page with the letters CV. It appears in the browser tab, the README and the Dokploy template.
- **Brand resources:** the icon and the full logo can be downloaded from [`docs/brand`](https://github.com/victorcastro/aptum/tree/main/docs/brand), with a transparent background.

## [0.1.2] - 2026-12-25

- **Database:** the Dokploy template and `compose.yml` use a fixed version of the database image, so a new installation does not change on its own.

## [0.1.1] - 2026-12-25

- **Tailor CV to a job:** this page is turned off until it is ready. It was not in the menu, but its address opened it.

## [0.1.0] - 2026-12-25

First public release of Aptum, a free CV builder that you install yourself.

- **CVs for each type of job:** keep up to 5 profiles, each with its own experience, studies and skills.
- **PDF and Word:** two PDF templates, with a simple layout that applicant tracking systems (ATS) can read.
- **Easy to install:** on a server with Dokploy or on your computer with Docker. The database is included and a setup page guides you.
- **Private:** your data stays in your own installation, and no AI service is used.
- **Update notice:** administrators see when there is a new version and how to install it. It can be turned off.

The interface is in English. See the [installation guide](https://github.com/victorcastro/aptum#install).
