# Cristopher Valera: portfolio

A one-page portfolio for SOC, detection engineering and incident response roles. Plain HTML, CSS and
JavaScript with no build step, deployable as-is to GitHub Pages. Every word on the page comes from
`content/resume.json`. A "lens" changes the headline role, the summary, the order of the case
studies and which skills are marked, so you can send each employer a version aimed at its role.

The background is **Signal Through Noise**, a seeded p5.js field (see `art/philosophy.md`). The
generative lab at `/art/` has seed navigation and every parameter on a slider.

## Run it locally

The page loads its content with `fetch`, so it must be served over http (opening `index.html` as a
file will not work):

```bash
npx serve .
```

Then open the address it prints (usually http://localhost:3000). Any static server works, for example
`python -m http.server 8000`.

## Edit the content

Everything is in **`content/resume.json`**:

| Field | What it controls |
| --- | --- |
| `person` | Name, location line, email, LinkedIn URL, the CV file (`cv`) and the photo (`photo`) |
| `facts` | The four facts at the foot of the first screen |
| `about.statement` / `about.accent` | The statement in the About section; the `accent` words are highlighted |
| `experience[]` | One entry per employer: `heading`, `roles` (title and dates), `place`, `points`, `open` (shown unfolded on desktop) |
| `cases[]` | The case studies: `title`, `sector`, `problem`, `did`, `outcome`, and `metrics` |
| `skills[]` | Skill groups; each has an `id` that lenses use to order them |
| `certifications[]`, `training[]`, `education[]`, `languages[]` | The certifications section |

Rules this content follows:

- **Never name a client organisation or a client's security vendors.** Describe client work by
  sector (banking, energy, aviation, logistics, government).
- **Only real figures.** Each case study has a `metrics` field, empty for now:

  ```json
  "metrics": { "before": 412, "after": 38, "unit": "alerts a week", "note": "after four weeks" }
  ```

  When both `before` and `after` are set, the case shows a before → after line. Leave them `null` to
  hide it.

### Add your photo

Save a portrait as **`photo.jpg`** in the site root, then set `"photo": "photo.jpg"` in
`content/resume.json`. The About section shows it beside the statement. No other change is needed.
A 4:5 portrait of at least 800×1000 pixels works best.

### Update the CV

`Download CV` links to **`resume-web.pdf`**, a copy of the resume with the phone number and the
town removed. The original `resume.pdf` is listed in `.gitignore`, so it is never committed or
published. When you update the resume, export a new version without the phone number and town, and
save it as `resume-web.pdf`.

## Lenses: one site, aimed at each employer

A lens is a small JSON file in `content/lenses/`. `?for=<lens>` in the address loads it:

| Address | Lens |
| --- | --- |
| `/` or `/?for=soc` | SOC (the default) |
| `/?for=detection` | Detection Engineering |
| `/?for=ir` | Incident Response |
| `/?for=anything-else` | Falls back to SOC |

The "View as" switch above the headline changes lens in place and updates the address.

A lens file holds:

```json
{
  "id": "detection",
  "label": "Detection Engineering",        // the switch's label
  "short": "Detection",                     // the switch's label on a phone
  "role": "detection engineer",             // the headline: "Cristopher Valera, detection engineer"
  "summary": "One or two sentences under the headline.",
  "caseOrder": ["login-anomaly", "uncommon-app", "hunting", "sole-responder"],
  "skillOrder": ["detection", "siem", "analysis", "edr", "ir", "itsm"],
  "highlightSkills": ["Detection tuning", "Threat hunting"]
}
```

(JSON allows no comments; they are only here to explain the fields.)

### Add a lens for one company

1. Copy the lens closest to the role: `content/lenses/detection.json` → `content/lenses/acme.json`.
   Use lowercase letters, digits and hyphens only in the file name. It becomes the `?for=` value.
2. Set `"id": "acme"`. Then edit `role`, `summary`, the order of `caseOrder` and `skillOrder`, and
   `highlightSkills` to match the job ad. Use only skills and cases that are already in
   `resume.json`: `highlightSkills` must match a skill's text exactly.
3. Send the employer `https://<your-site>/?for=acme`.
4. Optional: add `"acme"` to `toggle` in `content/lenses/index.json` to show it in the switch.
   Left out, the lens only opens from its link.

Lens files are public on GitHub Pages like every other file, so write nothing in them you would not
show the company.

## Deploy to GitHub Pages

1. Create a repository on GitHub and push this folder to it (the `main` branch):

   ```bash
   git add .
   git commit -m "Portfolio"
   git branch -M main
   git remote add origin https://github.com/<your-user>/<repo>.git
   git push -u origin main
   ```

2. On GitHub, open the repository's **Settings → Pages**. Under *Build and deployment*, choose
   **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
3. The site uses the custom domain **valerasec.tech**: the `CNAME` file in the root tells GitHub
   Pages so. Under **Settings → Pages → Custom domain** it should read `valerasec.tech`, and once the
   DNS check passes, tick **Enforce HTTPS**.
4. The canonical link and the Open Graph URLs in `index.html` and `art/index.html` already point to
   `https://valerasec.tech`. Change them there if the domain ever changes.

`.nojekyll` tells GitHub Pages to serve the files as they are.

## What is where

```
index.html            the page (its structure; the words come from content/)
css/site.css          the page's own styles
js/main.js            renders content/ and runs the lens switch, the experience folds
js/background.js      runs the background: no controls, capped pixel density, pauses in hidden tabs,
                      one still frame under "reduce motion"
art/signal.js         the generator, shared by the background and the lab
art/index.html        the generative lab (seed and parameter controls)
art/philosophy.md     the algorithmic philosophy behind the background
content/resume.json   all content
content/lenses/       one file per lens, plus index.json (default lens and the switch's order)
assets/               the design kit (tasteskill): system styles, motion, layout, diagrams; do not edit
assets/fonts/         self-hosted Pixelify Sans and JetBrains Mono (woff2) with their OFL licences
resume-web.pdf        the CV people download (no phone number)
share.jpg, favicon.svg
```

## Fonts

Headings (the hero's name and role, section titles, the wordmark) use **Pixelify Sans**; everything
else uses **JetBrains Mono**. Both are under the SIL Open Font License and are self-hosted in
`assets/fonts/` (`fonts.css` declares them; the licence texts sit beside the files).

Pixelify Sans is drawn on a grid of 11 font pixels to the em, so it only renders crisp at sizes that
are multiples of 11px (22, 33, 44 … 132) with `line-height: 1`. Keep to those steps when you change a
heading size in `css/site.css`; the sizes there step by breakpoint instead of scaling smoothly for the
same reason.

## Security

GitHub Pages cannot send HTTP headers, so the protections live in the pages and the code:

- **Content Security Policy** (a `<meta http-equiv>` tag at the top of `index.html` and
  `art/index.html`): scripts run only from this site, from the one pinned p5.js file, and, on the main
  page, the two short inline scripts in `<head>`, each allowed by its SHA-256 hash. Injected scripts,
  inline event handlers and scripts from other sites are refused; there are no forms, frames, plugins
  or workers to allow. **If you change either inline `<script>` in `index.html`, its hash changes**
  and the browser blocks it until you update the hash in the policy. To get the new hash:

  ```bash
  python -c "import re,hashlib,base64;s=open('index.html',encoding='utf-8').read();[print(base64.b64encode(hashlib.sha256(b.encode()).digest()).decode()) for b in re.findall(r'<script>(.*?)</script>',s,re.S)]"
  ```

- **Subresource integrity**: p5.js loads from jsDelivr with an `integrity` hash, so a changed file on
  the CDN is refused. Update the version and the hash together.
- **Escaped content**: `js/main.js` escapes every value from the JSON files before it becomes HTML.
  Link and image addresses pass an allowlist: the CV and photo must be files on this site, the email an
  address, and LinkedIn an `https://linkedin.com` URL. Anything else is dropped and logged in the console.
- **Lens names** (`?for=`) are checked against `[a-z0-9-]` before they are used in a file path.
- **Referrer policy**: other sites see only `https://valerasec.tech`, never the lens in the address.
- **Personal data**: `resume.pdf` (with the phone number) is git-ignored; only `resume-web.pdf` is
  published. Everything in `content/` is public once deployed.
- On GitHub: tick **Enforce HTTPS** under Settings → Pages once the domain is verified.

`serve.json` only affects the local preview (`npx serve`): it adds the trailing slash to `/art`, as
GitHub Pages does.

## Privacy and accessibility

- No analytics, cookies or trackers. The fonts are self-hosted; the only outside file is p5.js from
  jsDelivr (pinned to 1.11.3 with a subresource integrity hash).
- Fully usable by keyboard: a skip link, visible focus, and buttons for the lens switch and the
  experience folds.
- `prefers-reduced-motion` is respected: the background draws one still frame and lens changes
  happen without a fade.
- Text-heavy sections sit on a dim layer over the background, so text keeps WCAG AA contrast.
