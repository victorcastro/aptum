# Changelog

## [0.12.0] - 2027-01-01

- **Order of the projects:** drag a project in your CV to change its place, with the mouse, your finger or the keyboard. The PDF, Word and Markdown files, the copies of the CV and the backup files keep that order. A new project goes last.
- **CV review beside your CV:** on wide screens, the review is a column that stays in view, with its details open, while you edit. On smaller screens it goes first, above the header, and on a phone it is shorter: **See what to improve** opens the details.
- **Notes of the AI on your CV:** after a review with AI, the jobs, projects and sections it commented on are highlighted in purple. **AI notes** beside the title shows each note and takes you to the field. When you change that text, the highlight goes away and the part says that it changed.
- **AI in purple:** the buttons that use AI, the **CV review** panel and the results of the AI share a soft purple gradient, so you can tell them apart. **Import your CV** now says that AI reads the file.
- **AI Assistant:** everything about AI has its own page, in the **Settings** group of the menu. You can turn the assistant off without losing your key, test the connection and change the model. To add a key, choose the provider, follow the link to get one, test it and then choose the model.
- **AI options only when they work:** without an API key, or with the assistant off, **Improve with AI** and **Review with AI** are not shown, and **Import your CV** takes you to **AI Assistant**. While it is off, nothing is sent to your provider.
- **Analytics cookies:** if your installation uses Google Analytics, you change this choice in **Account**.
- **Database:** migration `0006` saves the order, and your projects start in the order you added them. Migration `0007` adds the switch of the assistant, which is on for the keys already saved.

## [0.11.1] - 2027-01-01

- **Dokploy:** the template shows `UPDATE_CHECK` in the **Environment** tab, so the notice of new versions is easier to turn off.
- **Development:** each version that ends in `.0` prepares its update for the official catalog of Dokploy, after testing a new installation and an update.

## [0.11.0] - 2027-01-01

- **Other links:** **Edit header** now shows every link of your CV. Besides portfolio, LinkedIn and GitHub, you can add, change, hide and remove other links, up to 10 in total. Before, the extra links of an imported CV were printed but could not be edited.
- **Repeated links:** a link that reads the same as another one, such as the same LinkedIn profile with and without `www.`, is printed only once. Importing a CV no longer saves it twice.
- **Security:** `js-yaml`, a development tool, is updated to fix CVE-2026-162278.

## [0.10.1] - 2026-12-27

- **Add your API key:** when an AI feature needs your key, the message is shorter and **Add API key** takes you straight to the field in **Settings**.

## [0.10.0] - 2026-12-27

- **CV review:** each CV shows a score from 0 to 100, what it is made of and what to improve, with a button that takes you there. Fixed rules calculate it, without AI. It replaces the list of missing sections.
- **What the score means:** how complete and detailed the CV is. It does not judge the writing or the spelling, and it does not predict the answer of a company or a filter.
- **Review with AI:** compares your CV with the job you want, in Spanish or English. It says how well they fit, what already helps you, what the job usually asks for and what to improve first. It never changes the score, and it can make mistakes.
- **What you need for the review with AI:** your own AI API key, saved in **Settings**. The texts of your CV are sent to that provider, which charges for up to six requests. The fields with your name and contact details are not sent, and Aptum tries to hide them inside the texts, but it can miss some. The result is lost when you reload the page.
- **CV page:** each job shows its edit button and has its dates next to its duration. The buttons to add say what they add, such as **Add experience**.
- **Development:** the demo accounts of the sign-in page are grouped by type of user. The tests of the API and the web are reorganised, and each README says where a new one goes.

## [0.9.0] - 2026-12-26

- **Improve with AI:** describe what you did in your own words and get a clearer text for your summary, a job, its responsibilities or a project, in Spanish or English. You compare it with your text, change what you want and decide whether to use it. Nothing is saved until you save the form.
- **Your figures, not invented ones:** when a useful figure is missing, Aptum asks for it once, and you can say that you do not know. Aptum compares the figures of the new text with yours and does not show a text when it finds one you did not write. It can miss unusual wording, and AI can get other details wrong, so read the text before you use it.
- **Target role:** each CV can keep the job you are looking for, in **Edit about**. It guides the new texts and is never printed.
- **What you need:** your own AI API key, saved in **Settings**. What you write is sent to that provider, which charges for it. One text takes up to five requests, and more if you try again after an error.
- **Database:** migration `0005` adds the target role. Backup files from earlier versions still work, but files saved with this version cannot be restored in an earlier one.

## [0.8.0] - 2026-12-26

- **Import your CV:** start an empty CV from a PDF or Word file you already have. AI reads it, asks for the details that are missing and shows what it found. Nothing is saved until you confirm.
- **What you need:** your own AI API key, saved in **Settings**. The text of the file, contact details included, is sent to that provider, which charges for it.
- **Checked against your file:** names, companies, contact details, years and texts that are not in it are left out, and Aptum tells you. AI can still make mistakes, for example with a country or a language level, so review everything before you save.
- **Limits:** up to 10 MB and 20 pages. Scanned files, which are images, cannot be read yet. The draft waits for 30 minutes and is not stored in the database.

## [0.7.0] - 2026-12-26

A cleaner base for the AI features. Nothing changes on the screen.

- **API:** what the code called a profile is now a CV. The routes are `/cvs` and `/cvs/current`, the header is `X-Aptum-CV` and the permission is `cv:manage_multiple`. Scripts that call the API must be updated.
- **Database:** migration `0004` renames the tables and keeps the data. Earlier versions cannot open the updated database, so back up first. Backup files from earlier versions still work.
- **Removed:** the unfinished job matching endpoint, `/matching`.
- **Documentation:** how to [contribute](CONTRIBUTING.md), how to [report a vulnerability](SECURITY.md), the [architecture](docs/architecture.md) and the [decisions](docs/decisions/README.md) behind it.
- **Development:** CI checks which modules may depend on each other, in the API and in the web.

## [0.6.0] - 2026-12-26

- **AI API key:** each user can save their own OpenAI, Anthropic, Google or DeepSeek key in **Settings** and choose a model from the provider's current list, ready for the AI features. Saving sends one tiny test request, billed by the provider. The key is stored encrypted and is not part of the backup file.
- **Development:** `scripts/run-develop.sh` starts the API, the web and a temporary database with demo users. In development, the sign-in page shows a panel with those accounts, ready to copy.
- **Settings:** now in the sidebar, under **Preferences**, for every user: AI key and privacy, next to **Backups**. The account menu opens **Account**, with your sessions and password.
- **Sign-in:** an eye button in the password field shows and hides the password. The **Session expired** notice is now under the form and can be closed.
- **My CVs:** switching CVs no longer shows a notice or a check mark; the sidebar only highlights the CV on screen.
- **New CV:** two clear choices, copy a CV you have or start empty, and a note under the name saying it is not printed.
- **Theme:** the light and dark mode button moved from the account menu to the header, next to the search bar. Dark is now the default.

## [0.5.0] - 2026-12-26

- **System info:** new page for administrators with the versions, hostname, disk space, server and database of the installation. **Copy details** puts them all in one text, ready to send for support.
- **Roles:** new permission `system:read`, which only administrators have by default.

## [0.4.0] - 2026-12-25

- **Export:** new page per CV, `/dashboard/cv/<id>/export`, with format, preview and download. The export entries of the menu are removed.
- **CV IDs:** random UUIDs replace the sequential numbers, and each CV has its own address.
- **Database:** migration `0002` converts the existing IDs and keeps the data. Earlier versions cannot open the updated database, so back up first.
- **Empty CVs:** three-step guide for basic details, latest experience and education. Every step can be skipped. Export appears once the CV has data.
- **Logo:** new icon and logo in the sidebar, sign-in and installer, with smaller letters in the icon.
- **Fixed:** the installer clears the session cookie of an earlier installation, which caused a false "Session expired" at sign-in.
- **Fixed:** the edit button of the company selector no longer overflows the form.

## [0.3.1] - 2026-12-25

- **Menu:** the administration options sit at the bottom, apart from your CVs and exports. Companies, skills, industries and degrees each have their own entry.

## [0.3.0] - 2026-12-25

- **Updates:** administrators can check for a new version from the account menu. The notice now appears within about an hour.
- **Restore a backup:** drag the file into the window or browse for it.
- **CVs, not profiles:** what Aptum called a profile is now simply a CV.
- **Appearance:** light and dark mode moved to the account menu. The other color themes are gone.

## [0.2.0] - 2026-12-25

- **Back up:** download the profiles you choose, with their whole CVs, from Settings.
- **Restore:** open a backup in any Aptum, and add, replace or leave out each profile.

## [0.1.6] - 2026-12-25

- **Dokploy:** the template offers a new version only when its image is ready. It has a [new address](README.md#on-a-server-with-dokploy).

## [0.1.5] - 2026-12-25

- **Logo:** the letters are always white, also on dark backgrounds.

## [0.1.4] - 2026-12-25

- **Releases:** every version passes all the checks before it is published.

## [0.1.3] - 2026-12-25

- **Logo:** Aptum has its own icon. Download it from [`docs/brand`](https://github.com/victorcastro/aptum/tree/main/docs/brand).

## [0.1.2] - 2026-12-25

- **Database:** new installations use a fixed version of the database image.

## [0.1.1] - 2026-12-25

- **Tailor CV to a job:** turned off until it is ready.

## [0.1.0] - 2026-12-25

First public release of Aptum, a free CV builder that you install yourself.

- **Profiles:** up to 5 CVs, one for each type of job.
- **Export:** PDF and Word, easy to read for applicant tracking systems (ATS).
- **Installation:** with Dokploy or Docker, with the database included and a guided setup.
- **Privacy:** your data stays in your installation, and no AI service is used.
- **Update notice:** administrators see when there is a new version.
