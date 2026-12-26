## What changes and why

## How you tested it

## Checklist

- [ ] The title is `v<x.y.z>: <main change>`, with the version in `VERSION`
- [ ] `VERSION` and the two versions in `dokploy` are raised and equal
- [ ] The API version is raised if `apps/api/aptum_api` changed, and the web version if `apps/web` changed
- [ ] `CHANGELOG.md` has an entry for this version
- [ ] A change in the API contract includes the web code that uses it
- [ ] The checks of each app I changed pass
- [ ] There are no code comments, secrets or personal data
