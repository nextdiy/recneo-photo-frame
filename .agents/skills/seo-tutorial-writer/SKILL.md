---
name: seo-tutorial-writer
description: >-
  Write SEO-driven, human-sounding tutorials and popular-science explainers for
  external blogs and communities (Blogger, WordPress, Medium, DEV.to, Hashnode,
  Substack, Reddit, Quora) to drive organic traffic and natural backlinks to
  Recneo (recneo.com). Use when the user asks to write a tutorial, explainer,
  科普文章, blog post, or outreach article for Recneo.
---

# SEO Tutorial & Explainer Writer (Recneo)

Write practical, low-AI-flavor tutorials and popular-science explainers backed by real search-volume keyword research, designed to rank on Google, get cited by AI search, and pass strict community moderation.

## Workflow

### Step 1: Pick the Angle by Target Platform

Match the format to where the post will live:

- **SEO blogs & static pages** (Blogger, WordPress.com, Google Sites, Telegra.ph, Tumblr, Notion): **How-to tutorial + light explainer**. Target a concrete long-tail search query and link naturally to 2–3 relevant Recneo tool pages.
- **Developer communities** (DEV.to, Hashnode, HackerNoon, Show HN): **Technical deep-dive / Build-in-Public**. Focus on real engineering details (vanilla JS, zero-upload local processing, binary JPEG/PNG EXIF segment editing vs. Canvas re-encoding & ICC profile loss).
- **General & photography communities** (Medium, Reddit, Quora, Substack): **Pain-point explainer / honest comparison**. Spend 80% on the concept or real-world problem; mention Recneo only as one free, local option.

### Step 2: Research Real Long-Tail Keywords First (Never Guess Titles)

Before drafting any SEO blog post, verify real search demand:

1. Use the `glasser` CLI (read the `glasser` skill if needed) with `anyapi /seo.keyword_suggestions`:
   - Parameters: `{"limit": 25, "keyword": "<seed>", "orderBy": "volume_desc", "language": "en", "location": 2840}`
   - Avoid `seo.keyword_ideas` for narrow long-tail discovery (it expands into broad generic terms).
   - Start with 1–2 tightly focused seeds (~$0.02/call). Always report Glasser run status, total charge, and the `Task URL`.
2. Pick keywords by **winnability**, not raw volume:
   - **Primary keyword (Title + opening)**: Monthly volume ≥ 50 and **KD ≤ 20** (prefer KD 0–15).
   - **Secondary keywords (Body & H2s)**: 2–4 close variants with low KD.
   - **Zero-KD question keywords (FAQ / H2s)**: Look for `does <platform> ...` or `how to ...` queries with **KD = 0** (e.g., `does discord remove exif data`). Answering them directly wins Featured Snippets and AI answers.

### Step 3: Structure the Article (80% Value, 20% Product)

Follow this flow for tutorials and explainers:

1. **Direct opening (2–3 sentences)**: Drop straight into a concrete real-life scenario. State what the post covers in plain language.
2. **Concept / fact-check section**: Explain *why* the problem happens or answer the zero-KD platform/technical questions concisely with real nuance (no hand-waving).
3. **Built-in / standard methods first**: Honestly show how to solve the task with tools the reader already has (iPhone, Mac Preview, Windows Properties, etc.). Then name the exact friction point where built-in tools fall short (batching, accidentally wiping camera EXIF, forced cropping, compression/ICC color shift).
4. **Natural Recneo mention (2–3 links max)**: Introduce Recneo as a free, open-source, browser-local option (no uploads, verifiable in DevTools Network tab). Link to the **exact matching sub-pages** rather than dumping every link on the homepage:
   - Photo frames (all-in-one): `https://recneo.com/photo-frame`
   - White borders (Instagram 4:5 / 1:1): `https://recneo.com/white-border`
   - Camera EXIF frames: `https://recneo.com/exif-frame`
   - 35mm film borders: `https://recneo.com/film-frame`
   - EXIF viewer & editor: `https://recneo.com/exif-editor`
   - Remove all EXIF / metadata: `https://recneo.com/remove-exif`
   - Remove GPS only: `https://recneo.com/remove-gps`
   - Combine / stitch photos: `https://recneo.com/combine-photos`
   - Split image / grid cutter: `https://recneo.com/split-image`
   - Redact / blur sensitive areas: `https://recneo.com/redact-image`
5. **Short practical closing (1–2 sentences)**: One grounded takeaway. Never write a generic summary paragraph.

### Step 4: De-AI Quality Pass (Mandatory Before Output)

Edit the draft ruthlessly against these rules:

- **Banned openings & filler**: Never use `"In today's digital age"`, `"Every photo you take"`, `"The problem is"`, `"In conclusion"`, `"Quick Tip for..."`, `"Whether you are a..."`, or `"Hope this helps"`.
- **Banned AI buzzwords**: `delve`, `crucial`, `seamlessly`, `robust`, `unlock`, `empower`, `landscape`, `game-changer`, `elevate`, `testament`, `effortlessly`, `comprehensive`.
- **Punctuation & rhythm**:
  - Limit em-dashes (`—`); prefer periods, commas, or parentheses.
  - Break symmetrical 3-bullet templates. Vary sentence length.
  - Use natural, conversational transitions (`Not quite:`, `These work fine for one-offs.`, `Same story with...`).
- **Concrete over vague**: Name actual UI labels (`Options → Location`, `Cmd + I`, `Details tab`), real aspect ratios (`4:5`, `2.39:1`), real file constraints (JPEG/PNG/WebP; RAW needs export first), and real caveats (Canvas framing re-encodes JPEG; only standalone EXIF tools edit binary segments losslessly).
- **Honest indie voice**: Write like a photographer/developer sharing practical notes, not a marketing brochure. Never call Recneo "the best tool".

### Step 5: Publish-Ready Delivery Format

Always deliver the final post with these ready-to-paste blocks:

1. **Keyword Selection Table**: Keyword | Est. US Monthly Volume | KD | Placement (plus Glasser charge & Task URL).
2. **Post Title** (built around the primary keyword, under ~65 chars when possible).
3. **Labels / Tags** (3–5 concise tags).
4. **Meta / Search Description** (**strictly ≤ 150 characters** — Blogger enforces a hard 150-char limit; count exact characters before outputting; aim for 130–148 chars with the primary keyword).
5. **Article Body**:
   - **For Blogger**: Always output **clean, paste-ready HTML** (for Blogger's **HTML 视图 / HTML view**), using `<h2>`, `<p>`, `<ul><li>`, `<strong>`, `<code>`, and `<a href="..." target="_blank" rel="noopener">` (explicitly omitting `nofollow` so links are guaranteed Dofollow without manual clicking). Never output raw Markdown for Blogger.
   - **For Markdown-native platforms** (DEV.to, Hashnode, HackMD, GitHub): Output clean Markdown.
6. **Platform Publishing Reminder** (e.g., on Blogger, click the top-left pencil icon → **HTML 视图** to paste the HTML directly, then switch back to **撰写视图** to preview; on DEV.to/Hashnode, set Canonical URL if cross-posting).
